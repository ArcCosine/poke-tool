# レギュレーションM-D データ追加・スキル更新計画

## 1. 概要
ポケモンチャンピオンズの「レギュレーションM-D」追加に伴い、公式Webページの参加ポケモン一覧から新規追加ポケモンを抽出し、マスターデータ・メガストーン定義・スプライト・レギュレーション設定を更新する。また、`add-regulation-pokemon` スキルに公式ページからのデータ取得手順を組み込む。

## 2. 取得元データ
- URL: `https://web-view.app.pokemonchampions.jp/battle/pages/events/rs179440087330payxlf/ja/pokemon.html`
- 新規追加ポケモン（23図鑑番号）:
  `326, 330, 335, 336, 352, 377, 378, 379, 380, 381, 474, 485, 486, 615, 638, 639, 640, 894, 895, 945, 973, 977, 978`
- 関連メガシンカ:
  - メガラティアス (`10062`)
  - メガラティオス (`10063`)
  - メガヒードラン (`10311`)
  - メガシャリタツ (`10322`)

## 3. 変更対象
1. `src/utils/pokemon.test.ts`: M-Dレギュレーション、新規ポケモン、メガヒードラン/メガシャリタツのメガストーン、新規アイテムのテスト追加（TDD Red）
2. `src/utils/pokemon.ts`: `megaStoneMap` に `メガヒードラン`（ヒードラナイト）、`メガシャリタツ`（シャリタツナイト）を追加
3. `public/data/regulations.json` & `scripts/regulations_config.json`: `M-D` を追加
4. `public/data/pokemon_master.json`, `moves_master.json`, `items_master.json`, `version.json`: PokeAPIから5言語対応データを取得し更新（既存M-Cポケモンにも `M-D` を付与）
5. `public/assets/pokemon-sprites/`: 新規ポケモン・メガシンカのスプライト画像を取得
6. `.agents/skills/add-regulation-pokemon/SKILL.md`: 公式URLからのレギュレーション取得・同期フローを追記
