# DHIS2 Software Factory

An app where team members triage DHIS2 tickets with AI agents. Agents draw on a curated set of skills developed in this repository.

## Language

### Skills

**Skill**:
A unit of agent capability authored in this repository and registered in the skill registry.
_Avoid_: developer-installed skills, plugin skills (never part of the product)

**Skill registry**:
The single source of truth listing every skill together with its category; all agent skill sets derive from it.
_Avoid_: skill list, skills index

**Category**:
The only grouping of skills — exactly two: **Agent** and **Platform**. Platform contains one shared DHIS2 platform skill and app-specific skills. The shared platform skill applies to every DHIS2 triage task; every registered skill feeds the triage agent.
_Avoid_: tag, group, agent membership

**Skills page**:
A read-only page for signed-in team members showing the registered skills grouped by category, always reflecting the currently deployed build.
_Avoid_: skills admin, skills editor
