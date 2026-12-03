// SPEC-078: accessories for the kids (slot `extra`) and for Dad (slot `dadExtra`), earned from the album and the Book of secrets, never sold.
// The data here (AC 1–2); the pictures and the 3D parts are checked by the same test as they come (steps 2 and 4 of the run).
const path = require("path");
const { pathToFileURL } = require("url");
const { test, expect } = require("./pw");

const core = () => import(pathToFileURL(path.join(__dirname, "..", "src", "core", "index.js")).href);
// AC 1–2: [id, from, en, ru]
const KIDS = [["none", "free", "None", "Ничего"], ["starshades", "page:park", "Star sunglasses", "Очки-звёздочки"], ["facepaint", "page:field", "Team face paint", "Боевая раскраска"],
  ["moustache", "page:city", "Funny moustache", "Смешные усы"], ["noseglasses", "page:school", "Nose glasses", "Очки с носом"], ["snorkel", "page:beach", "Snorkel mask", "Маска с трубкой"],
  ["scarf", "page:winter", "Winter scarf", "Тёплый шарф"], ["clownnose", "secrets:4", "Clown nose", "Нос клоуна"], ["cupcakehat", "secrets:12", "Mini cupcake", "Мини-пирожное"]];
const DAD = [["none", "free", "None", "Ничего"], ["partyhat", "page:park", "Party hat", "Праздничный колпак"], ["sweatband", "page:field", "Sweatband", "Спортивная повязка"],
  ["chefhat", "page:city", "Chef's hat", "Поварской колпак"], ["gradcap", "page:school", "Graduation cap", "Шапочка выпускника"], ["lei", "page:beach", "Flower necklace", "Цветочные бусы"],
  ["earmuffs", "page:winter", "Earmuffs", "Наушники-грелки"], ["curlers", "secrets:8", "Hair curlers", "Бигуди"], ["cupcakecrown", "secrets:12", "Cupcake crown", "Корона-пирожное"]];
const rows = list => list.map(q => [q.id, q.from, q.name.en, q.name.ru]);

test("16 items, each with a reward source, a picture and a 3D part", async () => {
  const { EXTRAS, DAD_EXTRAS, SLOTS, WORLDS, CFG } = await core();
  expect(rows(EXTRAS), "the kids' eight and none, in the order of the spec").toEqual(KIDS);
  expect(rows(DAD_EXTRAS), "Dad's eight and none").toEqual(DAD);
  expect(EXTRAS.length + DAD_EXTRAS.length - 2, "sixteen items besides the two nones").toBe(16);
  expect(SLOTS.extra, "the kids' slot").toBe(EXTRAS);
  expect(EXTRAS[0].id + DAD_EXTRAS[0].id, "none is the first of each list (a missing id in a save means none)").toBe("nonenone");
  for (const q of [...EXTRAS, ...DAD_EXTRAS]) {
    expect(Object.keys(q.name).sort(), `${q.id}: a name in four languages`).toEqual(["en", "es", "pt", "ru"]);
    for (const l of ["en", "es", "pt", "ru"]) expect(q.name[l].length, `${q.id} ${l}`).toBeGreaterThan(0);
    expect(q.price, `${q.id}: never sold`).toBeUndefined();
    const [kind, what] = q.from.split(":");
    if (kind === "page") expect(WORLDS, `${q.id}: a world's page`).toContain(what);
    else if (kind === "secrets") expect(CFG.SECRET_REWARDS, `${q.id}: a count of the Book`).toContain(Number(what));
    else expect(q.from, `${q.id}: free`).toBe("free");
  }
  const ids = [...EXTRAS, ...DAD_EXTRAS].map(q => q.id);
  expect(new Set(EXTRAS.map(q => q.id)).size + new Set(DAD_EXTRAS.map(q => q.id)).size, "unique ids in each list").toBe(ids.length);
  // every world's page gives one thing to the kids and one to Dad; each Book count gives at least one
  for (const w of WORLDS.slice(0, 6)) expect([EXTRAS, DAD_EXTRAS].map(l => l.filter(q => q.from === "page:" + w).length), w).toEqual([1, 1]);
  for (const n of CFG.SECRET_REWARDS) expect([EXTRAS, DAD_EXTRAS].reduce((a, l) => a + l.filter(q => q.from === "secrets:" + n).length, 0), `secrets ${n}`).toBeGreaterThan(0);
});
