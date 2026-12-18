# Recipes

Made by `tools/run-recipes.js --write` from the files in `tools/recipes/`. Every recipe here was built with the kit, compiled without a problem, and passed `tools/check-page.js --strict`. They call public practice services that need no key and no sign-in.

Each recipe is one file that gives a function: it takes the kit and returns the page.

```js
// my-recipe.js
module.exports = (kit) => { const p = kit.page({ ... }); ...; return p; };
```

To build one into the builder's `pages/` folder, from the Banana Studio folder:

```bash
node -e "const kit = require('./factory/src/kit.js'); console.log(kit.save(require('./my-recipe.js')(kit), 'pages').check)"
```

How to read one:

- `kit.page`, `kit.card` and `kit.part` make the **outside**. The card holds the four beats: what the recipe is **for**, what **goes in**, what **comes out**, and **when** to use it. A part's `y` counts from under the card.
- Each `kit.inside(p, id, ...)` is the **inside** of one part (or of the page, with `kit.PAGE`): `add` puts a component there, `wire` connects an output to an input, `pin` shows a field outside.
- The kit's file names look like `factory-90-01-a-slug` (two numbers, then words). That is the kit's rule, made for the presets that ship. For a tool of the person's own with another file name, build with the model alone: see `tools.md`.
- Start from the recipe closest to the task and change the address, the paths and the parts. Look up every kind and field you add in `inside-components.md`.

