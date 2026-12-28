# MenuSafe and related projects

This limited search covered GitHub READMEs and the Symphony specification on 28 December 2026. Only documentation was read. Nothing was installed. These comparisons describe the documented scope.

## Food tools

MenuSafe checks two menu snapshots against recipe rows. The owner can trace a difference and approve one change. The app needs structured CSVs and keeps history for one session.

- [AllerEasy](https://github.com/rhcompbuilds/Allereasy) offers a branded public menu, nutrition data and staff permissions. It suits ongoing menu management. MenuSafe lacks staff accounts and a shared audit trail.
- [Natasha’s Law MVP](https://github.com/ezzaansar/natasha-law-mvp) offers printable labels for food packed for direct sale. MenuSafe exports menu claims and history. Staff must prepare labels elsewhere.
- [Allergen Translator](https://github.com/Dkrem444/allergen-translator) accepts pasted recipes and links lines to an ingredient table. It also covers US allergens. MenuSafe requires declared ingredient evidence and currently covers the UK.
- [AllergenGrid](https://github.com/KanadeK/allergengrid) checks dishes against guest restrictions and traces shared equipment risks. It offers event records with integrity checks. MenuSafe lacks guest matching and needs a prior cross-contact assessment.

## Development workflows

MenuSafe uses local task definitions, path leases and checks on completion. A changed file can trigger another review. A person must resume stopped work.

- [Symphony](https://github.com/openai/symphony) polls a tracker and runs agents in separate workspaces. Its [specification](https://github.com/openai/symphony/blob/main/SPEC.md) covers retries. MenuSafe leaves dispatch and recovery to the next session.
- [Superpowers](https://github.com/obra/superpowers) guides design, test-first coding and review. MenuSafe checks results but cannot enforce the order of coding and testing.
- [CCPM](https://github.com/automazeio/ccpm) connects product plans to epics and GitHub issues for parallel work. MenuSafe coordinates through a shared checkout. Teams must update external issues separately.
- [OpenSpec](https://github.com/Fission-AI/OpenSpec) tracks proposed changes to specifications and archives accepted changes. MenuSafe links requirements to tests but needs manual updates when the design changes.
- [Beads](https://github.com/gastownhall/beads) tracks dependencies and syncs work across machines. MenuSafe can identify ready tasks but its leases coordinate sessions on one machine.
