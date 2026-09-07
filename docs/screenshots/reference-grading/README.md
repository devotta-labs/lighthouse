# Reference category UI comparison

These screenshots use representative sample data in an isolated preview of the
actual reference disclosure, grouping, and tooltip code with the app's compiled
styles. They are not new assessments of DHIS2-4681 or DHIS2-4682, or modifications
of any production run. Temporary capture code was removed after capture.

| Before | After |
| --- | --- |
| ![Confidence labels and broad placement](before.png) | ![Relationship categories and Jira-only duplicates](after.png) |

The originating community post moves to Related A. Jira candidates use B for
incomplete evidence and C for conflicting evidence. Documentation is Related C.
Sources retains all references that informed the assessment. Existing runs retain
the presentation shown on the left; new runs use the presentation on the right.

| B: incomplete evidence | B: missing information |
| --- | --- |
| ![B criteria on hover or focus](grade-criteria.png) | ![Expanded B explanation](grade-details.png) |

| C: conflicting evidence | C: unresolved conflict |
| --- | --- |
| ![C criteria on keyboard focus](conflict-criteria.png) | ![Expanded C explanation](conflict-details.png) |

The letters describe categories rather than numeric scores. A means probably the
same problem; B and C explain what prevents that conclusion. C can capture either
different observable symptoms or different claimed causes; its explanation states
the actual conflict and what remains unresolved.
