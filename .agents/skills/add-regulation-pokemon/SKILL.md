---
name: add-regulation-pokemon
description: >-
  Use this skill whenever new Pokémon are added to Pokémon Champions through a new regulation
  or update, to fetch official regulation Pokémon lists, sync master data and sprites,
  verify their learnable moves, integrate them into the damage and durability rankings,
  and sync cache versions.
---

# Add Regulation Pokémon to Rankings Skill

This skill automates the process of fetching newly added regulation Pokémon from official Pokémon Champions event pages, syncing master data (`pokemon_master.json`, `moves_master.json`, `items_master.json`, `regulations.json`), downloading sprites, ensuring all forms (including Mega Evolutions and form variants) have their learnable moves populated, and verifying that they appear in the damage and durability rankings.

## When to Use
- Whenever a new regulation (e.g., M-D, M-E) is introduced with an official Pokémon Champions regulation page URL.
- Whenever new Pokémon, Mega Evolutions, or form variants are added to `pokemon_master.json`.
- Whenever Pokémon have missing learnable moves or fail to appear in ranking lists (`StatSearch.tsx`).

## Workflow Steps

### Step 1: Fetch & Sync New Regulation Data from Official URL (When a New Regulation is Added)
When the user provides an official Pokémon Champions regulation page URL (e.g., `https://web-view.app.pokemonchampions.jp/battle/pages/events/<event-id>/ja/pokemon.html`), run:

```bash
npx tsx .agents/skills/add-regulation-pokemon/scripts/sync_regulation_from_url.ts \
  --reg <REG_ID> \
  --prev <PREV_REG_ID> \
  --url <OFFICIAL_URL>
```

This script will:
1. Parse `const pokemons = [...]` from the official HTML page.
2. Add `<REG_ID>` to `public/data/regulations.json` and `scripts/regulations_config.json`.
3. Propagate `<REG_ID>` to existing eligible Pokémon in `public/data/pokemon_master.json`.
4. Fetch any newly added species, Mega Evolutions, and regional forms from PokeAPI (with 5-language localization: `ja`, `en`, `ko`, `zh-Hant`, `zh-Hans`), plus missing moves (`moves_master.json`) and Mega Stones (`items_master.json`).
5. Download sprites to `public/assets/pokemon-sprites/`.
6. Increment `public/data/version.json`.

> **Note**: If the new regulation introduces brand-new Mega Evolutions not yet in `megaStoneMap` (`src/utils/pokemon.ts`), add their Mega Stone mappings to `megaStoneMap` and `MEGA_STONE_SLUGS` in `sync_regulation_from_url.ts`.

### Step 2: Run the Verification & Sync Script
Execute the helper script to detect any Pokémon with empty `learnable_moves` and automatically inherit them from their base species (e.g. Mega Absol Z from Absol):

```bash
npx tsx .agents/skills/add-regulation-pokemon/scripts/verify_and_sync_ranking_data.ts
```

### Step 3: Verify Master Data, Ranking Calculations, and UI
Run the test suites to ensure master data integrity, valid damage/durability indices, and StatSearch UI behavior:

```bash
npx vitest run src/utils/pokemon.test.ts src/utils/calculator.test.ts src/components/StatSearch/StatSearch.test.tsx
```

### Step 4: Build and Deploy
Ensure type-check and build pass, then deploy updated assets:

```bash
npx tsc -b && npx vite build
npm run deploy
```
