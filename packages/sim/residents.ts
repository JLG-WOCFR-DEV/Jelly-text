export const VILLAGERS = [
  {id: "guimauve", name: "Guimauve", shape: "mochi", flavor: "strawberry", house: "house-2", personality: "douce"},
  {id: "reglisse", name: "Réglisse", shape: "bunny", flavor: "cassis", house: "house-1", personality: "grognon"},
  {id: "praline", name: "Praline", shape: "cloud", flavor: "yuzu", house: "house-5", personality: "sportive"},
  {id: "berlingot", name: "Berlingot", shape: "drop", flavor: "lemon", house: "house-6", personality: "théâtral"},
  {id: "caramel", name: "Caramel", shape: "star", flavor: "cola", house: "house-7", personality: "gourmand"},
  {id: "dragee", name: "Dragée", shape: "ghost", flavor: "lime", house: "house-8", personality: "curieuse"},
] as const;
export type VillagerId = typeof VILLAGERS[number]["id"];
export const isVillagerId = (id: unknown): id is VillagerId => VILLAGERS.some(v => v.id === id);
