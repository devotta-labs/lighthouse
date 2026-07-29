from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path
from typing import Any

from harbor.models.trajectories import (
    Agent,
    FinalMetrics,
    Observation,
    ObservationResult,
    Step,
    ToolCall,
    Trajectory,
)
from harbor.utils.trajectory_utils import format_trajectory_json


def _stringify(value: Any) -> str:
    if isinstance(value, str):
        return value
    return json.dumps(value, sort_keys=True, ensure_ascii=False, default=str)


def _tool_name(part: dict[str, Any]) -> str | None:
    part_type = part.get("type")
    if part_type == "dynamic-tool":
        name = part.get("toolName")
        return name if isinstance(name, str) else "dynamic-tool"
    if isinstance(part_type, str) and part_type.startswith("tool-"):
        return part_type.removeprefix("tool-")
    return None


def _tool_arguments(value: Any) -> dict[str, Any]:
    if isinstance(value, dict):
        return value
    if value is None:
        return {}
    return {"value": value}


def _observation_content(part: dict[str, Any]) -> str | None:
    state = part.get("state")
    if state == "output-available":
        return _stringify(part.get("output"))
    if state == "output-error":
        return str(part.get("errorText") or "Tool execution failed")
    if state == "output-denied":
        return str(part.get("denialReason") or "Tool execution denied")
    return None


def _agent_step(step_id: int, parts: list[dict[str, Any]]) -> Step:
    text: list[str] = []
    reasoning: list[str] = []
    tool_calls: list[ToolCall] = []
    observations: list[ObservationResult] = []

    for part in parts:
        part_type = part.get("type")
        if part_type == "text" and isinstance(part.get("text"), str):
            text.append(part["text"])
        elif part_type == "reasoning" and isinstance(part.get("text"), str):
            reasoning.append(part["text"])

        tool_name = _tool_name(part)
        tool_call_id = part.get("toolCallId")
        if tool_name is None or not isinstance(tool_call_id, str):
            continue
        tool_calls.append(
            ToolCall(
                tool_call_id=tool_call_id,
                function_name=tool_name,
                arguments=_tool_arguments(part.get("input")),
                extra={"provider_executed": part.get("providerExecuted")}
                if "providerExecuted" in part
                else None,
            )
        )
        content = _observation_content(part)
        if content is not None:
            observations.append(
                ObservationResult(
                    source_call_id=tool_call_id,
                    content=content,
                    extra={"state": part.get("state")},
                )
            )

    return Step(
        step_id=step_id,
        source="agent",
        message="\n".join(text),
        reasoning_content="\n".join(reasoning) or None,
        tool_calls=tool_calls or None,
        observation=Observation(results=observations) if observations else None,
        llm_call_count=1,
    )


def _assistant_segments(parts: list[Any]) -> list[list[dict[str, Any]]]:
    segments: list[list[dict[str, Any]]] = [[]]
    for value in parts:
        if not isinstance(value, dict):
            continue
        if value.get("type") == "step-start":
            if segments[-1]:
                segments.append([])
            continue
        segments[-1].append(value)
    return [segment for segment in segments if segment]


def _message_text(parts: list[Any]) -> str:
    return "\n".join(
        part["text"]
        for part in parts
        if isinstance(part, dict)
        and part.get("type") == "text"
        and isinstance(part.get("text"), str)
    )


def _workflow_metadata(run_record: dict[str, Any]) -> dict[str, Any]:
    value = run_record.get("workflowResult")
    return value if isinstance(value, dict) else {}


def _duration_ms(workflow: dict[str, Any]) -> int | None:
    try:
        started = datetime.fromisoformat(
            str(workflow["startedAt"]).replace("Z", "+00:00")
        )
        completed = datetime.fromisoformat(
            str(workflow["completedAt"]).replace("Z", "+00:00")
        )
    except (KeyError, TypeError, ValueError):
        return None
    return max(0, round((completed - started).total_seconds() * 1_000))


def create_atif_trajectory(
    run_record: dict[str, Any],
    *,
    agent_name: str,
    agent_version: str,
    harbor_session_id: str | None,
) -> Trajectory:
    workflow = _workflow_metadata(run_record)
    workflow_result = workflow.get("result")
    workflow_result = workflow_result if isinstance(workflow_result, dict) else {}
    usage = workflow_result.get("usage")
    usage = usage if isinstance(usage, dict) else {}
    harness = run_record.get("executionHarness")
    harness = harness if isinstance(harness, dict) else {}

    prompt = run_record.get("prompt")
    if not isinstance(prompt, str):
        prompt = f"Run DHIS2 triage evaluation for {run_record.get('jiraKey', 'unknown')}."

    steps: list[Step] = [
        Step(
            step_id=1,
            timestamp=workflow.get("startedAt") or workflow.get("createdAt"),
            source="user",
            message=prompt,
        )
    ]
    transcript = run_record.get("transcript")
    for message in transcript if isinstance(transcript, list) else []:
        if not isinstance(message, dict):
            continue
        role = message.get("role")
        parts = message.get("parts")
        parts = parts if isinstance(parts, list) else []
        if role == "assistant":
            for segment in _assistant_segments(parts):
                steps.append(_agent_step(len(steps) + 1, segment))
        elif role in ("user", "system"):
            steps.append(
                Step(
                    step_id=len(steps) + 1,
                    source=role,
                    message=_message_text(parts),
                )
            )

    duration_ms = _duration_ms(workflow)
    return Trajectory(
        session_id=str(
            run_record.get("workflowRunId")
            or workflow_result.get("sessionId")
            or harbor_session_id
            or run_record.get("jiraKey")
        ),
        trajectory_id=str(
            run_record.get("workflowRunId")
            or harbor_session_id
            or run_record.get("jiraKey")
        ),
        agent=Agent(
            name=agent_name,
            version=agent_version,
            model_name=harness.get("model")
            if isinstance(harness.get("model"), str)
            else None,
            extra={
                "provider": harness.get("provider"),
                "reasoning_effort": harness.get("reasoningEffort"),
            },
        ),
        steps=steps,
        notes=(
            "Converted from the production workflow UIMessage transcript. "
            "Aggregate usage and duration are retained when available; "
            "per-step usage and timestamps are not exposed by the workflow."
        ),
        final_metrics=FinalMetrics(
            total_prompt_tokens=usage.get("inputTokens")
            if isinstance(usage.get("inputTokens"), int)
            else None,
            total_completion_tokens=usage.get("outputTokens")
            if isinstance(usage.get("outputTokens"), int)
            else None,
            total_steps=len(steps),
            extra={"duration_ms": duration_ms} if duration_ms is not None else None,
        ),
        extra={
            "jira_key": run_record.get("jiraKey"),
            "workflow_run_id": run_record.get("workflowRunId"),
            "run_status": run_record.get("runStatus"),
            "error": run_record.get("error"),
            "vercel_sandbox_name": run_record.get("sandboxName"),
        },
    )


def write_atif_trajectory(
    run_record: dict[str, Any],
    output_path: Path,
    *,
    agent_name: str,
    agent_version: str,
    harbor_session_id: str | None,
) -> Trajectory:
    trajectory = create_atif_trajectory(
        run_record,
        agent_name=agent_name,
        agent_version=agent_version,
        harbor_session_id=harbor_session_id,
    )
    output_path.write_text(
        format_trajectory_json(trajectory.to_json_dict()),
        encoding="utf-8",
    )
    return trajectory
