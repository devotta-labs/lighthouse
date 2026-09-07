# Reference grading UI comparison

These screenshots use representative sample data rendered with the actual
reference disclosure and grouping components. They are not a new assessment of
DHIS2-4681 or a modification of any existing production run. The temporary local
capture page was removed after capture.

| Before | After |
| --- | --- |
| ![Confidence labels and broad placement](before.png) | ![Defined letter grades and Jira-only duplicates](after.png) |

The originating community post moves from Potential duplicates to Related A.
The other Jira ticket is a potential duplicate graded B, and the documentation is
Related C. Sources retains all references that informed the assessment. Historical
runs keep the presentation shown on the left; new runs use the presentation on
the right.

![Expanded grade B with explicit missing evidence](grade-details.png)

![Grade B criteria available on hover or keyboard focus](grade-criteria.png)

The B tooltip defines an incomplete match. Expanding the entry shows exactly which
reproduction information is missing. The letter is the only badge text, while the
category and criteria are available on hover or keyboard focus.
