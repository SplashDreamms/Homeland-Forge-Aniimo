// Ported faithfully from core-engine

export interface FacilityConfigDef {
  name: string;
  slug: string;
  defaultCount: number;
  category: 'Materials' | 'Environment' | 'Aniimo Materials' | 'Materials Processing';
  hasLevels?: boolean;
  hasWorker?: boolean;
  ability?: string;
  personality?: string;
  unlocks: Record<number, number>;
  counts: number[];
  tooltip: string;
}

export const FACILITIES: FacilityConfigDef[] = [
  {
    name: 'Farmland',
    slug: 'farmland',
    defaultCount: 1,
    category: 'Materials',
    unlocks: { 1: 1, 2: 2, 3: 5, 4: 7, 5: 9, 6: 12, 7: 16, 8: 21 },
    counts: [4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40, 40],
    tooltip:
      'Lv.1: Wheat\nLv.2: Potato, Quick Wheat\nLv.3: Rice, Soybean\nLv.4: Rose, Cotton, Quick Potato\nLv.5: Strawberry, Lavender, Sugarcane\nLv.6: Ginseng, Grape, Premium Wheat, Quick Rice\nLv.7: Cranberry, Agave, Quick Strawberry\nLv.8: Sorghum',
  },
  {
    name: 'Woodland',
    slug: 'woodland',
    defaultCount: 1,
    category: 'Materials',
    unlocks: { 1: 2, 2: 4, 3: 7, 4: 11, 5: 14, 6: 18, 7: 23 },
    counts: [0, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 20],
    tooltip:
      'Lv.1: Willow Wood\nLv.2: Bamboo, Lemon\nLv.3: Cherry Blossom, Apple, Maple Syrup, Quick Bamboo\nLv.4: Palm Bark, Chestnut, Walnut, Quick Lemon\nLv.5: Natural Rubber, Coconut, Quick Maple Syrup\nLv.6: Cocoa, Orange Flower, Quick Coconut\nLv.7: Starfruit, Coffee Fruit, Quick Cocoa\nAlso yields Wood Blocks.',
  },
  {
    name: 'Mine',
    slug: 'mine',
    defaultCount: 1,
    category: 'Materials',
    hasWorker: true,
    ability: 'Earth',
    personality: 'Playful',
    unlocks: { 1: 3, 2: 6, 3: 9, 4: 12, 5: 15, 6: 18, 7: 21 },
    counts: [0, 0, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10],
    tooltip:
      'Lv.1: Rock\nLv.2: Clay\nLv.3: Shell\nLv.4: Copper Ore\nLv.5: Quartz Ore\nLv.6: Gem\nLv.7: Silver Ore\nAlso yields Mineral Sand.',
  },
  {
    name: 'Well',
    slug: 'well',
    defaultCount: 0,
    category: 'Materials',
    hasWorker: true,
    ability: 'Water',
    personality: 'Faithful',
    unlocks: { 1: 4, 2: 8, 3: 11, 4: 13, 5: 17, 6: 21 },
    counts: [0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 4],
    tooltip:
      'Lv.1: Well Water, Quick Well Water\nLv.2: Fresh Water\nLv.3: Quick Fresh Water\nLv.4: Deep Rock Spring Water, Quick Deep Rock Spring Water\nLv.5: Natural Mineral Spring Water, Quick Natural Mineral Spring Water\nLv.6: Snowmelt Cold Spring, Quick Snowmelt Cold Spring',
  },
  {
    name: 'Tidewhisper Sandcastle',
    slug: 'tidewhisper-sandcastle',
    defaultCount: 0,
    category: 'Aniimo Materials',
    hasWorker: true,
    ability: 'Leisure',
    personality: 'Judicious',
    unlocks: { 1: 5, 2: 8, 3: 13, 5: 22, 6: 23, 7: 24 },
    counts: [0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2],
    tooltip:
      'Lv.1: Sea Salt\nLv.2: Quick Sea Salt\nLv.3: Pearl (needs Warm)\nLv.5: Sweet Cone (needs Freeze)\nLv.6: Quick Cone (needs Freeze)\nLv.7: Shimmering Conch Shards, Quick Shimmering Conch Shards',
  },
  {
    name: 'Dewy House',
    slug: 'dewy-house',
    defaultCount: 0,
    category: 'Aniimo Materials',
    hasWorker: true,
    ability: 'Leisure',
    personality: 'Instinctive',
    unlocks: { 1: 6, 2: 11, 3: 24 },
    counts: [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2],
    tooltip: 'Lv.1: Aromathyst\nLv.2: Quick Aromathyst\nLv.3: Honey',
  },
  {
    name: 'Nimbus Bed',
    slug: 'nimbus-bed',
    defaultCount: 0,
    category: 'Aniimo Materials',
    hasWorker: true,
    ability: 'Leisure',
    personality: 'Judicious',
    unlocks: { 1: 10, 2: 13, 3: 16, 4: 24 },
    counts: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 2],
    tooltip: 'Lv.1: Wool\nLv.2: Quick Wool\nLv.3: Petals\nLv.4: Quick Petal',
  },
  {
    name: 'Starfall Hammock',
    slug: 'starfall-hammock',
    defaultCount: 0,
    category: 'Aniimo Materials',
    hasWorker: true,
    ability: 'Leisure',
    personality: 'Faithful',
    unlocks: { 1: 12, 2: 21 },
    counts: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 2],
    tooltip: 'Lv.1: Star (needs Cool)\nLv.2: Gold-Speck Cap (needs Warm)',
  },
  {
    name: 'Floral Windmill',
    slug: 'floral-windmill',
    defaultCount: 0,
    category: 'Aniimo Materials',
    hasLevels: false,
    hasWorker: true,
    ability: 'Leisure',
    personality: 'Nimble',
    unlocks: { 1: 18 },
    counts: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1],
    tooltip: 'Scales, Quick Scales (need Adequate)\nNot yet verified in game.',
  },
  {
    name: 'Heat Furnace',
    slug: 'heat-furnace',
    defaultCount: 0,
    category: 'Environment',
    hasLevels: false,
    unlocks: { 1: 7 },
    counts: [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3],
    tooltip:
      'Provides Warm or Scorching growing conditions for crops that need one.\nCovers a 9x9 area around itself; how many plots fit depends on what shares it.',
  },
  {
    name: 'Cooling Unit',
    slug: 'cooling-unit',
    defaultCount: 0,
    category: 'Environment',
    hasLevels: false,
    unlocks: { 1: 7 },
    counts: [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 3],
    tooltip:
      'Provides Cool or Freeze growing conditions for crops that need one.\nCovers a 9x9 area around itself; how many plots fit depends on what shares it.',
  },
  {
    name: 'Sunlamp',
    slug: 'sunlamp',
    defaultCount: 0,
    category: 'Environment',
    hasLevels: false,
    unlocks: { 1: 9 },
    counts: [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 3],
    tooltip:
      'Provides Adequate growing conditions for crops that need one.\nCovers a 9x9 area around itself; how many plots fit depends on what shares it.',
  },
  {
    name: 'Carousel Mill',
    slug: 'carousel-mill',
    defaultCount: 1,
    category: 'Materials Processing',
    hasWorker: true,
    ability: 'Wind',
    personality: 'Tenacious',
    unlocks: { 1: 2, 2: 5, 3: 9, 4: 13, 5: 16, 6: 18, 7: 21, 8: 23 },
    counts: [0, 1, 1, 1, 1, 1, 1, 1, 2],
    tooltip:
      'Lv.1: Wheatmeal\nLv.2: Tofu, Milled Rice\nLv.3: Lavender Powder\nLv.4: Rice Drink, Ginseng Powder\nLv.5: Refined Flour, Coconut Oil\nLv.6: Cocoa Powder, Coconut Milk, Pearl Powder\nLv.7: Gold Dust, Sorghum Flour, Bright Silver Powder\nLv.8: Shimmering Conch Sand, Ground Coffee',
  },
  {
    name: 'Crafting Table',
    slug: 'crafting-table',
    defaultCount: 1,
    category: 'Materials Processing',
    hasWorker: true,
    ability: 'Artisanship',
    personality: 'Judicious',
    unlocks: { 1: 3, 2: 5, 3: 7, 4: 9, 5: 12, 6: 15, 7: 18, 8: 20, 9: 22 },
    counts: [0, 0, 1, 1, 1, 1, 1, 1, 1, 2],
    tooltip:
      'Lv.1: Wood Sculpture\nLv.2: Bamboo Ware, River-Washed Stones, Premium River-Washed Stones\nLv.3: Rose Freshener, Pottery, Premium Rose Freshener\nLv.4: Bouquet, Shell Ornament, Lavender Sachet\nLv.5: Wind Chime, Star Wish Lantern, Dream Catcher, Advanced Wind Chime\nLv.6: Rubber Duck, Pearl Necklace, Woven Toy, Porcelain\nLv.7: Dye, Gemstone Dust, Flowers in a Bottle, Advanced Gemstone Dust\nLv.8: Doll, Star Diamond, Pearl Face Cream\nLv.9: Quicksilver Springstone, Premium Quicksilver Springstone, Glitter Powder, Orange Flower Scented Mat',
  },
  {
    name: 'Claw Game Cooker',
    slug: 'claw-game-cooker',
    defaultCount: 1,
    category: 'Materials Processing',
    hasWorker: true,
    ability: 'Fire',
    personality: 'Practical',
    unlocks: { 1: 4, 2: 5, 3: 7, 4: 9, 5: 12, 6: 16, 7: 19, 8: 23 },
    counts: [0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 2],
    tooltip:
      'Lv.1: Bread, Premium Bread\nLv.2: Roasted Soybeans\nLv.3: Maple Candy Roasted Potatoes, Apple Tart, Rose Shortbread\nLv.4: Lavender Cookies, Apple Candy\nLv.5: Grape Candy, Caramel Nut Chips\nLv.6: Maple Candy Star, Coconut Cookie\nLv.7: Flower Bread, Berry Chocolate Coconut Pudding, Premium Berry Chocolate Coconut Pudding\nLv.8: Starfruit Bread, Cocoa Sorghum Cookies, Honey Coffee Bread',
  },
  {
    name: 'Jukebox Dryer',
    slug: 'jukebox-dryer',
    defaultCount: 1,
    category: 'Materials Processing',
    hasWorker: true,
    ability: 'Dark',
    personality: 'Nimble',
    unlocks: { 1: 4, 2: 5, 3: 7, 4: 10, 5: 12, 6: 14, 7: 18, 8: 21, 9: 23 },
    counts: [0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 2],
    tooltip:
      'Lv.1: Potato Chips\nLv.2: Dried Lemon Slices\nLv.3: Dried Cherry Blossom, Dried Bean Curd\nLv.4: Dried Apple Slices, Dried Strawberries\nLv.5: Nuts, Dried Ginseng\nLv.6: Dried Grapes, Shredded Coconut\nLv.7: Dried Cranberries, Dried Flowers\nLv.8: Dried Orange Flower, Agave Fiber\nLv.9: Coffee Beans, Dried Starfruit',
  },
  {
    name: 'Simmering Pot',
    slug: 'simmering-pot',
    defaultCount: 0,
    category: 'Materials Processing',
    hasWorker: true,
    ability: 'Fire',
    personality: 'Tenacious',
    unlocks: { 1: 5, 2: 7, 3: 9, 4: 12, 5: 15, 6: 18, 7: 21, 8: 23 },
    counts: [0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 2],
    tooltip:
      'Lv.1: Plain Rice Porridge\nLv.2: Rose Concentrate\nLv.3: Rock Candy, Strawberry Jam, Maple Candy Apple Jam\nLv.4: Chestnut Puree, Grape Jam, Ginseng Porridge\nLv.5: Maple Sugar Chunk, Malt Sugar\nLv.6: Cocoa Spread, Cranberry Jam, Agave Syrup\nLv.7: Potato Starch, Sorghum Porridge, Orange Flower Syrup\nLv.8: Crystal Jelly, Starfruit Jam',
  },
  {
    name: 'Phonolfactory Table',
    slug: 'phonolfactory-table',
    defaultCount: 0,
    category: 'Materials Processing',
    hasWorker: true,
    ability: 'Perfumery',
    personality: 'Instinctive',
    unlocks: { 1: 6, 2: 7, 3: 10, 4: 14, 5: 17, 6: 19, 7: 22, 8: 24 },
    counts: [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 2],
    tooltip:
      'Lv.1: Bamboo Joss Stick\nLv.2: Rose Incense, Cherry Incense\nLv.3: Lavender Incense, Lemon Incense, Advanced Lemon Incense\nLv.4: Herbal Ginseng Aroma\nLv.5: Soap, Premium Soap\nLv.6: Orange Flower Incense, Mixed Perfume, Lotion, Premium Mixed Perfume\nLv.7: Coconut Milk Lotion, Gold Dust Sachet, Orange Flower Skin Balm\nLv.8: Honey Balm, Shimmering Conch Powder',
  },
  {
    name: 'Bouncy Brew Keg',
    slug: 'bouncy-brew-keg',
    defaultCount: 0,
    category: 'Materials Processing',
    hasWorker: true,
    ability: 'Water',
    personality: 'Energetic',
    unlocks: { 1: 6, 2: 9, 3: 13, 4: 17, 5: 19, 6: 22, 7: 25 },
    counts: [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2],
    tooltip:
      'Lv.1: Wheat Tea, Toasted Rice Green Tea\nLv.2: Potato Kvass, Strawberry Juice, Apple Juice, Sugarcane Juice\nLv.3: Grape Juice, Ginseng Water, Grape Lemon Drink, Walnut Milk\nLv.4: Cranberry Juice, Coconut Cooler\nLv.5: Agave Drink, Hot Cocoa, Coconut Cocoa, Orange Flower Dew\nLv.6: Red Sorghum Rice Drink, Sugar Core Sweet Cone, Cocoa Sweet Cone\nLv.7: Iced Americano',
  },
  {
    name: 'Blazing Stove',
    slug: 'blazing-stove',
    defaultCount: 0,
    category: 'Materials Processing',
    hasWorker: true,
    ability: 'Fire',
    personality: 'Nimble',
    unlocks: { 1: 8, 2: 10, 3: 13, 4: 16, 5: 18, 6: 22 },
    counts: [0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 2],
    tooltip:
      'Lv.1: Soy Sauce Fried Rice, Creamy Potato Soup, Cherry Blossom Rice Ball, Premium Potato Soup, Gingerbread Base, Shimmering Conch Cushion, Honey Starfruit Juice, Mocha Sauce, Savory Crystal Jelly Salad\nLv.2: Tanghulu, Soy Sauce Tofu, Sugar-Roasted Chestnuts\nLv.3: Steamed Vermicelli Roll, Ginseng Chestnut Cake, Walnut Cake\nLv.4: Jello, Strawberry Candy, Rich Grape Compote, Premium Jello\nLv.5: Strawberry Cream Puff, Cranberry Chocolate\nLv.6: Shredded Coconut Cake, Cranberry Soft Cake, Orange Flower Rice Drink',
  },
  {
    name: 'Pickling Jar',
    slug: 'pickling-jar',
    defaultCount: 0,
    category: 'Materials Processing',
    hasWorker: true,
    ability: 'Dark',
    personality: 'Playful',
    unlocks: { 1: 8, 2: 10, 3: 13, 4: 16, 5: 19, 6: 21, 7: 24 },
    counts: [0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 2],
    tooltip:
      'Lv.1: Soy Sauce, Salted Cherry Blossom\nLv.2: Sweet Rice Drink, Cider Vinegar, Premium Sweet Rice Wine\nLv.3: Rice Vinegar, Salted Lemon, Premium Salted Lemon\nLv.4: Candied Strawberries\nLv.5: Candied Orange Flower\nLv.6: Sorghum Fermented Mash\nLv.7: Coffee Honey, Salt-Preserved Starfruit',
  },
  {
    name: 'Joy Wheel Loom',
    slug: 'joy-wheel-loom',
    defaultCount: 0,
    category: 'Materials Processing',
    hasWorker: true,
    ability: 'Wind',
    personality: 'Faithful',
    unlocks: { 1: 7, 2: 10, 3: 15, 4: 19, 5: 21, 6: 25 },
    counts: [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 2],
    tooltip:
      'Lv.1: Cotton Thread\nLv.2: Woolen Yarn, Cotton Fabric\nLv.3: Palm Rope, Wool Fabric\nLv.4: Dyed Cotton Fabric\nLv.5: Sisal Plush Mat\nLv.6: Shimmering Conch Shawl, Premium Shimmering Conch Shawl',
  },
  {
    name: 'Dance Pad Polisher',
    slug: 'dance-pad-polisher',
    defaultCount: 0,
    category: 'Materials Processing',
    hasWorker: true,
    ability: 'Lightning',
    unlocks: { 1: 2, 2: 5, 3: 7 },
    counts: [0, 1],
    tooltip:
      'Lv.1: Growth Bud\nLv.2: Growth Flower\nLv.3: Growth Fruit\nMakes Aniimo EXP, not Home Coins.',
  },
  {
    name: 'Aniipod Maker',
    slug: 'aniipod-maker',
    defaultCount: 0,
    category: 'Materials Processing',
    hasWorker: true,
    ability: 'Lightning',
    unlocks: { 1: 3, 2: 6, 3: 9 },
    counts: [0, 0, 1],
    tooltip: 'Lv.1: Aniipod\nLv.2: Aniipod Pro\nLv.3: Aniipod Mega\nAniipods are for catching Aniimo, not for selling.',
  },
  {
    name: 'Woodworking Bench',
    slug: 'woodworking-bench',
    defaultCount: 0,
    category: 'Materials Processing',
    hasWorker: true,
    ability: 'Artisanship',
    personality: 'Energetic',
    unlocks: { 1: 6, 2: 10, 3: 14, 4: 18, 5: 22 },
    counts: [0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4],
    tooltip:
      'Lv.1: Rough Lumber\nLv.2: Standard Planks\nLv.3: Laminated Beams\nLv.4: Densified Timber Component\nLv.5: Faux-Wood Frame\nTurns Wood Blocks into RV level-up materials.',
  },
  {
    name: 'Chimney Kiln',
    slug: 'chimney-kiln',
    defaultCount: 0,
    category: 'Materials Processing',
    hasWorker: true,
    ability: 'Fire',
    personality: 'Practical',
    unlocks: { 1: 6, 2: 10, 3: 14, 4: 18, 5: 22 },
    counts: [0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4],
    tooltip:
      'Lv.1: Coarse-Sifted Ore\nLv.2: Sintered Ore Brick\nLv.3: Refined Ore\nLv.4: Microcrystalline Ore Plate\nLv.5: Ceramoclast Component\nTurns Mineral Sand into RV level-up materials.',
  },
];

export const ANIIPOD_TIERS = ['aniipod', 'aniipod_pro', 'aniipod_mega'] as const;

export const OPTIONAL_LIGHTNING_FACILITIES = new Set<string>([
  'Dance Pad Polisher',
  'Aniipod Maker',
]);

export const OPTIONAL_LIGHTNING_RECIPES_BY_FACILITY: Record<string, readonly string[]> = {
  'Dance Pad Polisher': ['growth_bud', 'growth_flower', 'growth_fruit'],
  'Aniipod Maker': ['aniipod', 'aniipod_pro', 'aniipod_mega'],
};

export const OPTIONAL_LIGHTNING_RECIPE_IDS = [
  'growth_bud',
  'growth_flower',
  'growth_fruit',
  'aniipod',
  'aniipod_pro',
  'aniipod_mega',
] as const;

export const SPECIAL_RECIPES = [
  { name: 'rose_shortbread', facility: 'Claw Game Cooker' },
  { name: 'potato_kvass', facility: 'Bouncy Brew Keg' },
  { name: 'ginseng_porridge', facility: 'Simmering Pot' },
  { name: 'strawberry_candy', facility: 'Blazing Stove' },
  { name: 'flowers_in_a_bottle', facility: 'Crafting Table' },
  { name: 'lotion', facility: 'Phonolfactory Table' },
  { name: 'orange_flower_rice_drink', facility: 'Blazing Stove' },
  { name: 'honey_coffee_bread', facility: 'Claw Game Cooker' },
] as const;

export const SEASON = {
  name: 'Harvest Moon Festival',
  currency: 'Moonray Wheat',
  points: 'Harvest Moon Points',
  minHomeLevel: 10,
  over: true,
  recipeNotes: [
    { name: 'harvest_platter' },
    { name: 'umbral_pickle' },
    { name: 'umbral_hot_pot' },
    { name: 'umbral_sweet_and_spicy_sauce' },
  ],
} as const;

export interface LevelUpCostDef {
  coins: number;
  items: [string, number][];
}

export const LEVEL_UP_COSTS: Record<number, LevelUpCostDef> = {
  2: { coins: 140, items: [['wood_block', 3]] },
  3: { coins: 800, items: [['wood_block', 25]] },
  4: { coins: 2900, items: [['wood_block', 100], ['mineral_sand', 120]] },
  5: { coins: 7300, items: [['wood_block', 550], ['mineral_sand', 250]] },
  6: { coins: 32000, items: [['wood_block', 1300], ['mineral_sand', 700]] },
  7: { coins: 69000, items: [['rough_lumber', 290], ['coarse_sifted_ore', 360]] },
  8: { coins: 180000, items: [['rough_lumber', 1100], ['coarse_sifted_ore', 640]] },
  9: { coins: 260000, items: [['rough_lumber', 1520], ['coarse_sifted_ore', 800]] },
  10: { coins: 510000, items: [['rough_lumber', 2000], ['coarse_sifted_ore', 2400]] },
  11: { coins: 680000, items: [['standard_planks', 320], ['sintered_ore_brick', 350]] },
  12: { coins: 1060000, items: [['standard_planks', 910], ['sintered_ore_brick', 480]] },
  13: { coins: 1930000, items: [['standard_planks', 1230], ['sintered_ore_brick', 760]] },
  14: { coins: 2620000, items: [['standard_planks', 1590], ['sintered_ore_brick', 1060]] },
  15: { coins: 3760000, items: [['laminated_beams', 390], ['refined_ore', 150]] },
  16: { coins: 4900000, items: [['laminated_beams', 480], ['refined_ore', 310]] },
  17: { coins: 8630000, items: [['laminated_beams', 630], ['refined_ore', 380]] },
  18: { coins: 11600000, items: [['laminated_beams', 800], ['refined_ore', 520]] },
  19: { coins: 17100000, items: [['densified_timber_component', 400], ['microcrystalline_ore_plate', 220]] },
  20: { coins: 20800000, items: [['densified_timber_component', 490], ['microcrystalline_ore_plate', 270]] },
  21: { coins: 34300000, items: [['densified_timber_component', 830], ['microcrystalline_ore_plate', 460]] },
  22: { coins: 52600000, items: [['densified_timber_component', 1190], ['microcrystalline_ore_plate', 1320]] },
  23: { coins: 98830000, items: [['faux_wood_frame', 370], ['ceramoclast_component', 390]] },
  24: { coins: 125750000, items: [['faux_wood_frame', 690], ['ceramoclast_component', 460]] },
  25: { coins: 152970000, items: [['faux_wood_frame', 830], ['ceramoclast_component', 520]] },
};

export const LEVEL_UP_CHAINS: [string[], string[]] = [
  ['wood_block', 'rough_lumber', 'standard_planks', 'laminated_beams', 'densified_timber_component', 'faux_wood_frame'],
  ['mineral_sand', 'coarse_sifted_ore', 'sintered_ore_brick', 'refined_ore', 'microcrystalline_ore_plate', 'ceramoclast_component'],
];

export const FACILITY_FOOTPRINTS: Record<string, [number, number]> = {
  Farmland: [2, 2],
  Woodland: [4, 4],
  Mine: [5, 5],
  Well: [2, 2],
  'Tidewhisper Sandcastle': [5, 5],
  'Dewy House': [2, 2],
  'Nimbus Bed': [5, 5],
  'Starfall Hammock': [5, 5],
  'Floral Windmill': [5, 5],
  'Heat Furnace': [1, 1],
  'Cooling Unit': [2, 2],
  Sunlamp: [1, 1],
  'Carousel Mill': [5.5, 5.5],
  'Crafting Table': [4, 4],
  'Claw Game Cooker': [3.5, 3.5],
  'Simmering Pot': [1.5, 1.5],
  'Phonolfactory Table': [3.5, 3.5],
  'Bouncy Brew Keg': [3, 3],
  'Blazing Stove': [2.5, 1.75],
  'Pickling Jar': [2.5, 2],
  'Jukebox Dryer': [2.5, 2.5],
  'Joy Wheel Loom': [4, 4],
  'Woodworking Bench': [2, 1.5],
  'Chimney Kiln': [5.5, 5.5],
  'Dance Pad Polisher': [2.5, 2.5],
  'Aniipod Maker': [4.5, 4.5],
  'Storage Unit': [2, 2],
};

export const HOMELAND_PLOT_SIZE = { w: 20, h: 15 };
export const HOMELAND_PLOTS: number[][] = [
  [13, 14, 15, 16],
  [12, 7, 8, 9],
  [11, 4, 3, 6],
  [10, 2, 1, 5],
];

export const PERSONALITY_PAIRS = [
  { letters: ['I', 'E'] as const, names: ['Instinctive', 'Energetic'] as const },
  { letters: ['N', 'S'] as const, names: ['Nimble', 'Practical'] as const },
  { letters: ['F', 'T'] as const, names: ['Faithful', 'Tenacious'] as const },
  { letters: ['P', 'J'] as const, names: ['Playful', 'Judicious'] as const },
] as const;

export function personalityLetter(name: string): string | null {
  const pair = PERSONALITY_PAIRS.find((p) => (p.names as readonly string[]).includes(name));
  return pair ? pair.letters[pair.names.indexOf(name as never)] : null;
}

export function opposedPersonality(name: string): string | null {
  const pair = PERSONALITY_PAIRS.find((p) => (p.names as readonly string[]).includes(name));
  return pair ? pair.names[1 - pair.names.indexOf(name as never)] : null;
}

export const FACILITY_CATEGORIES = [
  'Materials',
  'Environment',
  'Aniimo Materials',
  'Materials Processing',
] as const;

export const FACILITY_CATEGORY_BY_NAME = new Map<string, FacilityConfigDef['category']>(
  FACILITIES.map((f) => [f.name, f.category]),
);

export const MAX_HOME_LEVEL = 25;

export const MODULE_MAX_LEVELS: Record<string, number[]> = {
  ecological_module: [0, 0, 1, 1, 1, 1, 2, 3, 3, 3, 4, 5, 5, 6, 6, 6, 7, 8, 8, 8],
  kitchen_module: [0, 1, 1, 2, 2, 2, 2, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6, 7, 7],
  resource_detector: [0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 4, 5, 5, 6, 6, 7, 7, 8, 8],
  crafting_module: [0, 0, 0, 0, 1, 1, 2, 2, 2, 3, 3, 4, 4, 4, 4, 4, 5, 6, 7, 7],
};

export function atHomeLevel<T>(list: readonly T[], homeLevel: number): T {
  const idx = Math.max(1, Math.min(homeLevel, list.length)) - 1;
  return list[idx];
}

export const ANIIMO_MAX: (number | null)[] = [
  null,
  8,
  11,
  14,
  17,
  20,
  22,
  24,
  26,
  28,
  30,
  32,
  34,
  36,
  38,
  40,
  42,
  43,
  44,
  45,
];

export function getMaxAniimosAtLevel(homeLevel: number): number {
  const idx = Math.max(1, Math.min(Math.round(homeLevel), ANIIMO_MAX.length - 1));
  return ANIIMO_MAX[idx] ?? 45;
}

export interface FacilityTierConfig {
  count: number;
  level: number;
}

export function simpleSetup(homeLevel: number): {
  facilities: Record<string, FacilityTierConfig[]>;
  modules: Record<string, number>;
} {
  const facilities: Record<string, FacilityTierConfig[]> = {};
  for (const f of FACILITIES) {
    const unlocked = Object.entries(f.unlocks || {})
      .filter(([, need]) => need <= homeLevel)
      .map(([level]) => Number(level));
    if (unlocked.length === 0) {
      facilities[f.name] = [{ count: 0, level: 1 }];
    } else {
      facilities[f.name] = [
        { count: atHomeLevel(f.counts, homeLevel), level: Math.max(...unlocked) },
      ];
    }
  }
  const modules: Record<string, number> = {};
  for (const [mod, caps] of Object.entries(MODULE_MAX_LEVELS)) {
    modules[mod] = atHomeLevel(caps, homeLevel);
  }
  return { facilities, modules };
}
