# DHIS2 triage evaluation: DHIS2-21795

<!-- harbor-eval jira-key: DHIS2-21795 -->

Run the production DHIS2 triage workflow for this ticket and submit its
structured result for deterministic grading.

Ticket: DHIS2-21795
Summary: Program notifications fail and throws the error "org.hisp.dhis.user.CurrentUserUtil.getCurrentUserDetails()" is null
Source: https://dhis2.atlassian.net/browse/DHIS2-21795

The custom Harbor agent deliberately invokes the same configured
workflow-backed coding-agent harness as the legacy evaluator. That workflow
fetches the live Jira summary, description, affected versions, and attachments.
Jira comments are grader provenance only and are not included in the model
prompt, matching the legacy evaluator.
