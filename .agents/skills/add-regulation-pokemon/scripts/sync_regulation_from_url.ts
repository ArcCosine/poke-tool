import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../../../../');
const dataDir = path.join(rootDir, 'public/data');
const cacheDir = path.join(rootDir, 'scripts/cache');
const spritesDir = path.join(rootDir, 'public/assets/pokemon-sprites');

fs.mkdirSync(cacheDir, { recursive: true });
fs.mkdirSync(spritesDir, { recursive: true });

interface LocalizedName {
  ja: string;
  en: string;
  ko?: string;
  'zh-Hant'?: string;
  'zh-Hans'?: string;
  [key: string]: string | undefined;
}

interface PokemonMaster {
  id: number;
  name: LocalizedName;
  types: string[];
  base_stats: {
    hp: number;
    attack: number;
    defense: number;
    sp_attack: number;
    sp_defense: number;
    speed: number;
  };
  abilities: LocalizedName[];
  regulations: string[];
  learnable_moves: number[];
}

interface MoveMaster {
  id: number;
  name: LocalizedName;
  type: string;
  category: string;
  power: number;
  accuracy: number;
  pp: number;
}

interface ItemMaster {
  id: number;
  name: LocalizedName;
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchJsonCached(url: string, cacheFile: string): Promise<any> {
  const fullPath = path.join(cacheDir, cacheFile);
  if (fs.existsSync(fullPath)) {
    return JSON.parse(fs.readFileSync(fullPath, 'utf-8'));
  }
  await delay(100);
  const res = await fetch(url, {
    headers: { 'User-Agent': 'poke-tool-sync/1.0' },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  const data = await res.json();
  fs.writeFileSync(fullPath, JSON.stringify(data, null, 2), 'utf-8');
  return data;
}

function extractLocalizedNames(
  names: Array<{ language: { name: string }; name: string }>,
  fallback: string
): LocalizedName {
  const find = (lang: string) =>
    names.find((n) => n.language.name.toLowerCase() === lang.toLowerCase())
      ?.name;

  const ja = find('ja') || find('ja-Hrkt') || fallback;
  const en = find('en') || fallback;
  const ko = find('ko') || en;
  const zhHant = find('zh-hant') || en;
  const zhHans = find('zh-hans') || zhHant;

  return {
    ja,
    en,
    ko,
    'zh-Hant': zhHant,
    'zh-Hans': zhHans,
  };
}

function buildMegaLocalizedName(
  base: LocalizedName,
  varietyName: string
): LocalizedName {
  const suffix = varietyName.endsWith('-mega-x')
    ? 'X'
    : varietyName.endsWith('-mega-y')
      ? 'Y'
      : varietyName.endsWith('-mega-z')
        ? 'Z'
        : '';

  const jaSuffix = suffix;
  const enSuffix = suffix ? ` ${suffix}` : '';
  const koSuffix = suffix;
  const zhSuffix = suffix;

  return {
    ja: `メガ${base.ja}${jaSuffix}`,
    en: `Mega ${base.en}${enSuffix}`,
    ko: `메가${base.ko || base.en}${koSuffix}`,
    'zh-Hant': `超級${base['zh-Hant'] || base.en}${zhSuffix}`,
    'zh-Hans': `超级${base['zh-Hans'] || base.en}${zhSuffix}`,
  };
}

async function downloadSprite(
  pokemonId: number,
  pokemonData: any
): Promise<boolean> {
  const dest = path.join(spritesDir, `${pokemonId}.png`);
  if (fs.existsSync(dest)) return false;

  const candidateUrls = [
    `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/home/${pokemonId}.png`,
    pokemonData?.sprites?.other?.home?.front_default,
    pokemonData?.sprites?.other?.['official-artwork']?.front_default,
    pokemonData?.sprites?.front_default,
  ].filter(Boolean) as string[];

  for (const url of candidateUrls) {
    try {
      await delay(50);
      const res = await fetch(url);
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      fs.writeFileSync(dest, buf);
      return true;
    } catch {
      // try next URL
    }
  }
  console.warn(`[WARN] Could not download sprite for ID ${pokemonId}`);
  return false;
}

// Known Mega Stone slugs per base dex ID (for new Mega Evolutions)
const MEGA_STONE_SLUGS: Record<number, string[]> = {
  380: ['latiasite'],
  381: ['latiosite'],
  485: ['heatranite'],
  978: ['tatsugirinite'],
};

async function parseWebPokemonIds(url: string): Promise<number[]> {
  console.log(`Fetching regulation page: ${url}`);
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0' },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  const html = await res.text();
  const match = html.match(/const pokemons\s*=\s*(\[[\s\S]*?\]);/);
  if (!match) {
    throw new Error('Could not find `const pokemons = [...]` in HTML');
  }
  const entries: Array<[string, number, string]> = JSON.parse(match[1]);
  const dexIds = Array.from(
    new Set(entries.map((e) => parseInt(e[0].split('-')[0], 10)))
  ).sort((a, b) => a - b);

  console.log(
    `Parsed ${entries.length} entries (${dexIds.length} unique dex numbers).`
  );
  return dexIds;
}

async function main() {
  const args = process.argv.slice(2);
  let regId = '';
  let url = '';
  let prevReg = '';

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--reg' && args[i + 1]) regId = args[++i];
    else if (args[i] === '--url' && args[i + 1]) url = args[++i];
    else if (args[i] === '--prev' && args[i + 1]) prevReg = args[++i];
  }

  if (!regId || !url) {
    console.error(
      'Usage: npx tsx sync_regulation_from_url.ts --reg <M-D> --url <URL> [--prev <M-C>]'
    );
    process.exit(1);
  }

  const webDexIds = await parseWebPokemonIds(url);
  const webDexSet = new Set(webDexIds);

  const pokemonPath = path.join(dataDir, 'pokemon_master.json');
  const movesPath = path.join(dataDir, 'moves_master.json');
  const itemsPath = path.join(dataDir, 'items_master.json');
  const regsPath = path.join(dataDir, 'regulations.json');
  const configPath = path.join(rootDir, 'scripts/regulations_config.json');
  const versionPath = path.join(dataDir, 'version.json');

  const pokemonList: PokemonMaster[] = JSON.parse(
    fs.readFileSync(pokemonPath, 'utf-8')
  );
  const movesList: MoveMaster[] = JSON.parse(
    fs.readFileSync(movesPath, 'utf-8')
  );
  const itemsList: ItemMaster[] = JSON.parse(
    fs.readFileSync(itemsPath, 'utf-8')
  );
  const regulations = JSON.parse(fs.readFileSync(regsPath, 'utf-8'));
  const regConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));

  const movesMap = new Map<number, MoveMaster>(
    movesList.map((m) => [m.id, m])
  );
  const existingPokemonIds = new Set(pokemonList.map((p) => p.id));

  // 1. Ensure regulation exists in regulations.json
  if (!regulations.some((r: { id: string }) => r.id === regId)) {
    regulations.push({
      id: regId,
      name: {
        ja: `レギュレーション${regId}`,
        en: `Regulation ${regId}`,
        ko: `레귤레이션 ${regId}`,
        'zh-Hant': `規則 ${regId}`,
        'zh-Hans': `规则 ${regId}`,
      },
    });
    fs.writeFileSync(regsPath, `${JSON.stringify(regulations, null, 2)}\n`);
    console.log(`Added ${regId} to regulations.json`);
  }

  // 2. Update existing pokemon regulations
  let updatedExisting = 0;
  for (const poke of pokemonList) {
    const matchesPrev = prevReg ? poke.regulations.includes(prevReg) : false;
    const matchesWeb = webDexSet.has(poke.id);
    if ((matchesPrev || matchesWeb) && !poke.regulations.includes(regId)) {
      poke.regulations.push(regId);
      updatedExisting++;
    }
  }
  console.log(`Updated ${regId} flag on ${updatedExisting} existing entries.`);

  // 3. Identify new dex IDs not yet in pokemon_master.json
  const newDexIds = webDexIds.filter((id) => !existingPokemonIds.has(id));
  console.log(`New dex IDs to add (${newDexIds.length}):`, newDexIds);

  let addedPokemonCount = 0;
  let downloadedSprites = 0;

  for (const dexId of newDexIds) {
    const speciesData = await fetchJsonCached(
      `https://pokeapi.co/api/v2/pokemon-species/${dexId}/`,
      `species_${dexId}.json`
    );
    const baseNames = extractLocalizedNames(
      speciesData.names,
      speciesData.name
    );

    let defaultMoves: number[] = [];

    for (const variety of speciesData.varieties) {
      const varietyName: string = variety.pokemon.name;
      const isDefault: boolean = variety.is_default;
      const isMega = varietyName.includes('-mega');
      const isRegional =
        varietyName.includes('-alola') ||
        varietyName.includes('-galar') ||
        varietyName.includes('-hisui') ||
        varietyName.includes('-paldea');

      // Skip cosmetic-only alternate forms (e.g. tatsugiri-droopy, tatsugiri-droopy-mega)
      if (!isDefault && !isMega && !isRegional) {
        continue;
      }
      if (
        isMega &&
        (varietyName === 'tatsugiri-droopy-mega' ||
          varietyName === 'tatsugiri-stretchy-mega')
      ) {
        continue;
      }

      const idMatch = variety.pokemon.url.match(/\/pokemon\/(\d+)\//);
      if (!idMatch) continue;
      const pokemonId = parseInt(idMatch[1], 10);

      if (existingPokemonIds.has(pokemonId)) continue;

      const pData = await fetchJsonCached(
        variety.pokemon.url,
        `pokemon_${pokemonId}.json`
      );

      const types = pData.types.map((t: any) => t.type.name);
      const getStat = (name: string) =>
        pData.stats.find((s: any) => s.stat.name === name)?.base_stat ?? 0;

      const base_stats = {
        hp: getStat('hp'),
        attack: getStat('attack'),
        defense: getStat('defense'),
        sp_attack: getStat('special-attack'),
        sp_defense: getStat('special-defense'),
        speed: getStat('speed'),
      };

      const abilities: LocalizedName[] = [];
      for (const a of pData.abilities) {
        const abData = await fetchJsonCached(
          a.ability.url,
          `ability_${a.ability.name}.json`
        );
        abilities.push(extractLocalizedNames(abData.names, a.ability.name));
      }

      const learnable_moves: number[] = [];
      for (const m of pData.moves) {
        const mMatch = m.move.url.match(/\/move\/(\d+)\//);
        if (!mMatch) continue;
        const moveId = parseInt(mMatch[1], 10);
        if (moveId <= 0) continue;
        learnable_moves.push(moveId);

        if (!movesMap.has(moveId)) {
          try {
            const mData = await fetchJsonCached(
              m.move.url,
              `move_${moveId}.json`
            );
            movesMap.set(moveId, {
              id: moveId,
              name: extractLocalizedNames(mData.names, mData.name),
              type: mData.type.name,
              category: mData.damage_class.name,
              power: mData.power || 0,
              accuracy: mData.accuracy || 100,
              pp: mData.pp || 0,
            });
          } catch (err) {
            console.warn(`Failed to fetch move ${moveId}:`, err);
          }
        }
      }

      if (isDefault && learnable_moves.length > 0) {
        defaultMoves = [...learnable_moves];
      }

      const finalMoves =
        learnable_moves.length > 0 ? learnable_moves : [...defaultMoves];

      const name = isMega
        ? buildMegaLocalizedName(baseNames, varietyName)
        : baseNames;

      pokemonList.push({
        id: pokemonId,
        name,
        types,
        base_stats,
        abilities,
        regulations: [regId],
        learnable_moves: finalMoves,
      });
      existingPokemonIds.add(pokemonId);
      addedPokemonCount++;

      const downloaded = await downloadSprite(pokemonId, pData);
      if (downloaded) downloadedSprites++;

      console.log(
        `[ADD] ${name.ja} (${name.en}) [ID: ${pokemonId}] moves=${finalMoves.length}`
      );
    }

    // Add Mega Stones if applicable
    const stoneSlugs = MEGA_STONE_SLUGS[dexId] || [];
    for (const slug of stoneSlugs) {
      try {
        const itemData = await fetchJsonCached(
          `https://pokeapi.co/api/v2/item/${slug}/`,
          `item_${slug}.json`
        );
        const itemId: number = itemData.id;
        if (!itemsList.some((i) => i.id === itemId || i.name.ja === extractLocalizedNames(itemData.names, slug).ja)) {
          const itemNames = extractLocalizedNames(itemData.names, slug);
          // Insert before "なし" (id 99999) if present
          const noneIdx = itemsList.findIndex((i) => i.id === 99999);
          const newItem: ItemMaster = { id: itemId, name: itemNames };
          if (noneIdx >= 0) {
            itemsList.splice(noneIdx, 0, newItem);
          } else {
            itemsList.push(newItem);
          }
          console.log(`[ITEM] Added ${itemNames.ja} (${itemNames.en}) [ID: ${itemId}]`);
        }
      } catch (err) {
        console.warn(`Failed to fetch mega stone ${slug}:`, err);
      }
    }
  }

  // 4. Update regulations_config.json
  regConfig.regulations[regId] = {
    description: prevReg
      ? `Regulation ${regId}: ${prevReg} pool plus ${regId} added Pokémon.`
      : `Regulation ${regId}: Added Pokémon from official page.`,
    new_pokemon_ids: newDexIds,
  };
  fs.writeFileSync(configPath, `${JSON.stringify(regConfig, null, 2)}\n`);

  // 5. Save master files & bump version.json
  fs.writeFileSync(pokemonPath, `${JSON.stringify(pokemonList, null, 2)}\n`);
  fs.writeFileSync(
    movesPath,
    `${JSON.stringify(Array.from(movesMap.values()), null, 2)}\n`
  );
  fs.writeFileSync(itemsPath, `${JSON.stringify(itemsList, null, 2)}\n`);

  const newVersion = Date.now();
  fs.writeFileSync(
    versionPath,
    `${JSON.stringify({ version: newVersion }, null, 2)}\n`
  );

  console.log(
    `Done! Added ${addedPokemonCount} pokemon entries, downloaded ${downloadedSprites} sprites, updated version to ${newVersion}.`
  );
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
