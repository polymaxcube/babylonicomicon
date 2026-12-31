# Contributing to Babylonicomicon

Thank you for helping grow the open-source AI Grimoire for Web-Native 3D Games!

## Adding a New Skill ("Spell")

Every skill lives under `.agents/skills/<skill-name>/SKILL.md` with YAML frontmatter:

```markdown
---
name: your-skill-name
description: >-
  Clear 1–2 sentence description explaining exactly when an AI agent should load this skill.
---
```

### Quality Bar for Every Skill

1. **Web-First Discipline**: Respect WebGPU's `<= 4` lights/mesh limit, fast initial load, and clean disposal (`node.dispose(false, false)`).
2. **Concrete Over Vague**: Include exact numbers, formulas, file contracts, and failure modes learned from real builds — avoid generic textbook filler.
3. **Mandatory Verification Gate**: End every skill with an objective check (e.g., `npm run build`, `node scripts/validate-glb.mjs`, headless Blender EEVEE visual inspection, or `[F3]` Perf HUD budget check).
4. **Clean-Room & MIT Compatible**: Never commit proprietary models, third-party paid assets, API keys, or copyrighted IP.

## Submitting Pull Requests

1. Fork the repository and create a feature branch (`git checkout -b feat/my-skill`).
2. Run `npm run build` to confirm the starter app compiles cleanly with zero TypeScript errors.
3. If adding or updating scripts, test them against sample input before opening your PR.
4. Add your skill to the index tables in `README.md` and `AGENTS.md`.
