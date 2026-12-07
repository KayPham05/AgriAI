## Jira Issue
AGRI-XXX

## Loại thay đổi
<!-- Tick every type that applies. Ticking Bug fix requires the `bug` label and a complete Bug section. -->
- [ ] Bug fix
- [ ] Feature
- [ ] Refactor
- [ ] Documentation
- [ ] Test
- [ ] CI / tooling
- [ ] Experiment
- [ ] Chore

## Summary
[Briefly explain the purpose of the pull request]

## Changes
- Add module X to ai/
- Update API endpoint Y

## Bug
<!-- Fill every subsection when Bug fix is ticked; delete this section otherwise. -->
### Jira
<!-- Existing Jira Bug key, for example AGRI-123. Never invent a key. -->

### Root cause
<!-- What caused the bug, with file:line when known. -->

### Fix
<!-- How this pull request fixes it. -->

### Regression test IDs
<!-- Testcase IDs or test names that failed before the fix and pass after it. -->

### Evidence before fix
<!-- Failing CI run, Run History row or reproduction steps. -->

### Evidence after fix
<!-- Passing CI run or retest result. -->

## Testing
- [x] Unit tests for module X pass
- [x] Manual local verification completed

## AI Experiment Information
- Experiment ID: EXP-XXX
- Dataset Version: vX.X
- Primary Metric: Macro-F1 0.885

## Checklist
- [ ] Code runs locally without errors
- [ ] Linting and formatting pass
- [ ] Relevant tests are included
- [ ] The diff contains no secret, API key, or password
- [ ] Related documentation is updated
