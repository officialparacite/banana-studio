# Getting started with Banana Studio

A step-by-step guide for someone who has never seen the project. It takes about half an hour. Every step says what you should see next.

The pictures were taken on a practice copy, so the address in them has another port number. Yours is `http://127.0.0.1:7788`.

## 1. What it is

- Banana Studio builds small web tools from ready-made parts: text boxes, buttons, labels, tables.
- **Outside** you design what people see. You drag parts onto a page and set how they look.
- **Inside** each part you wire how it works: call an address, do math, put the answer into a label.
- When the tool is done you export it as one Tampermonkey userscript.
- The exported tool runs in your own browser. It needs no server and no terminal.

## 2. What you need

- Linux
- Node 20 or newer (it comes with npm)
- git
- Chromium or Google Chrome
- the Tampermonkey extension, from your browser's extension store

Get node, npm and git with one line:

| System | Command |
|---|---|
| Arch | `sudo pacman -S nodejs npm git` |
| Debian, Ubuntu | `sudo apt install nodejs npm git` |
| Fedora | `sudo dnf install nodejs npm git` |

Check the versions:

```bash
node --version
npm --version
git --version
```

You should see three version numbers. The first must start with `v20` or higher. If your system's Node is older, get a newer one from https://nodejs.org.

## 3. Download it

```bash
git clone https://github.com/officialparacite/banana-studio.git
cd banana-studio
```

There is nothing to install. You don't need `npm install`: Banana Studio uses only what comes with Node.

Optional: run the tests.

```bash
npm test
```

They take a few minutes and open their own hidden browser. Each check prints a line that starts with `PASS`, and each test file ends with a line like `--- 28/28 passed`. The tests never touch your own pages.

## 4. Start it

1. Start the server:

   ```bash
   npm start
   ```

   You should see `Banana Studio builder: http://127.0.0.1:7788`, then where your pages and exports are kept, then `Ctrl+C to stop.`

2. Open `http://127.0.0.1:7788` in Chromium or Google Chrome.

   You should see the builder with the first Factory preset open, **01.01 · Labels and badges**.

![The first start](img/01-first-start.png)

- To stop the server, press Ctrl+C in the terminal.
- To use another port: `BANANA_PORT=7790 npm start`, then open `http://127.0.0.1:7790`.
- Your work lives in three folders inside the project: `pages/` (your pages), `dist/` (your exports) and `libs/` (JavaScript libraries your pages use). They are yours. Git ignores them.

## 5. Connect the bridge

At the top right there is a red button, **Bridge: off. Click to install**.

The bridge is a small userscript. The builder runs on your own machine, and a page there can't call other sites by itself. The bridge lets it do that through Tampermonkey. You need it for two things: calls to other sites while you build, and designing parts on a site. The practice site that comes with Banana Studio needs no bridge.

1. Install the Tampermonkey extension in your browser, if you haven't.
2. In the builder, click **Bridge: off. Click to install**. A new tab opens for the install. Its title is **Script Installation**.
3. Click **Install** there. The tab closes by itself.
4. Go back to the builder and reload it. The button turns green and says **Bridge: on**, with the bridge's version in brackets, like **Bridge: on (0.5.0.035)**. The line at the bottom says **BRIDGE: ON**.

If Tampermonkey shows a warning that it can't run scripts, open your browser's extensions page, open the details of Tampermonkey, turn on **Allow User Scripts**, and reload the builder.

The first time the bridge calls a site, Tampermonkey may ask whether to allow it. Allow it. That first call can take a few seconds; the next ones are quick. If the button ever says **Bridge: update**, click it, reinstall, and reload the builder.

## 6. A tour of the screen

### Outside

This is what you see first. It is where you design the look.

![Outside](img/02-outside.png)

- **Top**: **New** makes a page. **Design** and **Run** switch between building the page and using it. **Export** writes the userscript.
- **Pages** (left, top): your pages, in groups. Click a group to open it, click a page to open the page.
- **Components** (left, below): the parts you can place. Drag one onto the page, or double-click it to add it below the rest.
- **The stage** (middle): your page on a grid. Click a part to select it. Drag it to move it, drag its edges to resize it.
- **Look** (right): how the selected part looks: its text, place, colors. The other tabs there are **JSON**, **Export** and **Help**.
- **The line at the bottom**: how many pages you have, whether the page is saved, its problems, and the state of the bridge.

### Inside

Double-click a part, or select it and click **Go inside ›**. You land on a dark canvas. This is where you wire what the part does.

![Inside a button](img/03-inside.png)

- **Inside components** (left): what you can add. Call an API, Put into a part, If, Compare, math, text, lists, Open a link, Script and more.
- **The canvas** (middle): the part's own box sits on the edge (**This button**), with what it sends out (**clicked**). The colored lines at the top say what each wire color means.
- **Details** (right): the settings of what you clicked, its problems, what went in and came out on the last run, and a note. **Help** is next to it.
- **Back out**: the arrow at the top left of the canvas, or Esc.

## 7. Build your first tool, step by step

The tool is called "Who is it". You type a number, click a button, and a label shows a made-up person's name. The names come from a public practice service, `jsonplaceholder.typicode.com`. It needs no key and no sign-in.

**No bridge yet?** Use the practice site that comes with Banana Studio. In step 9 type `http://127.0.0.1:7788/practice/api/people/` as the address, and in steps 12 and 19 type `mchen` in place of `3`. Everything else is the same. The pictures below were made that way.

### Outside: the look

1. Click **New** at the top. A small window, **New page**, opens.
2. Type `who-is-it` in **Name**. Leave **A page of its own** picked. Click **Make it**.
   You should see a new page with the title **Who is it**. It already has a panel and a status bar that says **Ready**.
3. In **Components** on the left, double-click **Text box**. A text box is added below the rest. Its name is `text1`.
4. Double-click **Button**. You should see a button named `button1`.
5. Double-click **Label**. You should see a label named `label1`.
6. Click the button on the page. In **Look** on the right, find **Text**, type `Look up` and press Enter. The button now says **Look up**.
7. Click the label on the page. In **Look**, set its **Text** to `nobody yet` and press Enter.

That is the whole outside. You can drag the three parts to where you like them.

### Inside: what the button does

8. Double-click the **Look up** button. You are now inside it. On the left edge of the canvas there is a box, **This button**, with one dot beside the word **clicked**.
9. In **Inside components**, double-click **Call an API**. A box named **Call an API** appears on the canvas. Click its **Address** box and type `https://jsonplaceholder.typicode.com/users/` (keep the last slash).
10. Drag from the dot beside **clicked** to the dot beside **run** on Call an API.
    You should see a violet dashed wire. It means: when the button is clicked, run this call.
11. In **Inside components**, double-click **A part of the page**. In its **Part** box pick **text1 (text box)**. Now drag from the dot beside **value** and drop it on the right end of the **Address** box of Call an API.
    You should see a sky blue wire and a small chip, **text1**, at the end of the address. Whatever is typed in the text box is added to the end of the address.

![The text box wired into the end of the address](img/04-address-wired.png)

12. Click the title of **Call an API**. In **Details** on the right, under **Test this call**, there is a box beside `{{text1}}`. Type `3` there. Then click the **Test this call** button.
    You should see a small gray badge with a green dot and **200**. On the component, under **Answer**, there is now a row for each field of the answer: **name**, **email** and more, each with a dot.

![After Test this call](img/05-tested.png)

13. In **Inside components**, double-click **Put into a part**.
14. Drag from the dot beside **name** on Call an API and drop it on the **Value** box of Put into a part.
    You should see a sky blue wire for the name. A second violet wire, from **done** to **run**, is added for you: put the value in when the call is done.
15. In the **Into** box of Put into a part, pick **label1 (label)**.
    The line at the bottom should say **NO PROBLEMS**.

![Everything wired, zoomed out with Fit](img/06-all-wired.png)

16. Click the arrow at the top left of the canvas, or press Esc. You are outside again. Click the button: **Go inside ›** now shows the number 3, for the three components inside.

### Try it

17. Click **Run** at the top.
18. Click the text box on the page and type `3`.
19. Click **Look up**.
    You should see a made-up person's name in the label. The status bar on the page shows the call that was made.

![The tool in Run](img/08-run.png)

20. Click **Design** to go on building. The page is saved to `pages/who-is-it.json` by itself after every change.

## 8. Wires, pins and notes

### What the wire colors mean

| Color | What travels on the wire |
|---|---|
| violet, dashed | an event: something happened (clicked, changed, done) |
| sky blue | text |
| amber | a number |
| green | yes or no |
| pale, with beads | a list |
| light gray | a whole answer, or anything |

The dots on each component have the same colors, and so do the lines at the top of the canvas.

### Reading a wire

- Move the mouse over a wire. A small pill shows where the value comes from, the value itself if there is one, and where it goes.
- Click a wire. **Details** shows **Wire**, what kind it is, and its **From** and **To**.
- Click a wire and press Delete to remove it.

### Pins

Every setting inside has a small pin at its right end. Pin the settings you change often.

1. Go inside the **Look up** button.
2. Click the pin at the right end of the **Address** box. The pin turns white.
3. Go back out and click the button.
   You should see **Address** under **Pinned** in the **Look** tab. You can now change the address there, without going inside.

![A pinned address in the Look tab](img/07-pinned.png)

### Notes

Every part, every component inside and the page itself can carry a note: plain words for whoever reads it later. Outside, the note is the yellow box at the top of **Look**. Inside, it is under **Note** in **Details**.

## 9. Learn from the Factory presets

Banana Studio comes with 65 small presets in twelve chapters. Each one shows one idea. They are in **Pages** on the left, one group per chapter.

1. Click a group, like **Factory 04 · Math**. It opens and lists its presets.
2. Click a preset. It opens on the stage.
3. Read the **What this shows** card at the top of the page: what it is for, what goes in, what comes out, and when to use it.
4. Click **Run** and use the page.
5. Click **Design**, then double-click a part to go inside and see how it is wired.

![A preset in Run, with its What this shows card](img/10-preset-run.png)

![Inside the result label of the same preset](img/11-preset-inside.png)

| Chapter | What it shows |
|---|---|
| 01 Parts and looks | every outside part, and how to set its look |
| 02 Going inside: events | what a part sends out: clicked, Enter, changed, a row clicked, the page opened, the timer |
| 03 Values and wires | a value into a label, a gap in a text, one output to two inputs, a pinned value |
| 04 Math | add, subtract, multiply, divide, round, and a small chain of them |
| 05 Logic | Compare, Choose and If |
| 06 Text | Join text, Replace and Match |
| 07 Calls | Call an API, and using the fields of its answer |
| 08 Lists and tables | a list in a table, Filter, Count and Sum |
| 09 Doing things | Open a link, Copy, Download, Notify and more |
| 10 Script | your own JavaScript in a Script component |
| 11 Parts on an existing site | buttons and badges placed on a site's own pages |
| 12 Small complete tools | whole tools that put it all together |

The presets are yours: change them, export them or delete them (the ✕ on a page's row). A preset you delete stays deleted. To get the missing ones back, open the **Help** tab on the right and click **Bring back the Factory presets**. It leaves the others alone.

The presets that make calls use public practice services, so they need the bridge.

## 10. Export and use your tool

1. Open your page and click **Export** at the top right.
   The **Export** tab opens. You should see `File: dist/who-is-it.user.js`, `Version: 0.0.1` and the page's address, `https://example.com/banana/who-is-it`.

![The Export tab](img/09-export.png)

2. Click **Install in Tampermonkey**. A new tab named **Script Installation** opens, as it did for the bridge. Click **Install**. The tab closes by itself.
3. Click **Open the page**. A new tab opens at the page's address, and your tool shows there in place of the site's own page. The tab's title is the page's title.
4. Use it as you did in Run: type `3`, click **Look up**. The status bar of the tool shows the call, like `GET 200 jsonplaceholder.typicode.com/users/3`.

The export lists the sites your tool calls. They are on the **Export** tab under **Calls**. Tampermonkey lets the tool call those without asking. If it does ask about a call, allow it.

After a change, click **Export** again. Each export raises the version, so Tampermonkey sees it as an update: click **Install in Tampermonkey** again and it offers to update.

To give the tool to someone else, send them the file from `dist/`, or click **Copy script**. They only need Tampermonkey.

Where the page lives is up to you. Click empty space on the stage to see the page's settings in **Look**: **Site** (like `https://example.com`) and **Address** (a made-up address on that site, like `/banana/who-is-it`). Pick the site your tool calls most.

## 11. Parts on an existing site

A page doesn't have to live at an address of its own. It can put its parts onto a site's real pages.

1. Click **New**.
2. Type a name.
3. Pick **On an existing site**.
4. Type the address of a page of that site in **A page of that site**.
5. Click **Make it**.

Your parts then go into the site's page, or float over it. Designing on the site itself needs the bridge. Inside, the **Site** group of components can read from the site, type into it, press on it, hide things and highlight things.

Chapter 11 of the presets, **Factory 11 · Parts on an existing site**, shows each of these on the practice site, one idea at a time. Start there.

## 12. Build with an AI agent

The project comes with a skill: a folder of plain files that teaches an AI coding agent how to build Banana Studio pages for you. It covers the page file, every part, every inside component, wires and recipes. It is not tied to one agent.

1. Find the folder where your agent keeps its skills (its own documentation says where).
2. Install the skill there:

   ```bash
   node tools/install-skill.js --to <your agent's skills folder>
   ```

   The skill is copied to `banana-studio` in that folder, with a file that tells the agent where this project is. Without `--to` the command only prints how to use it and changes nothing.

   For opencode the skills folder is `~/.config/opencode/skills`: `node tools/install-skill.js --to ~/.config/opencode/skills`.
3. Ask your agent in plain words, for example: "Build a Banana Studio page with a text box and a button that looks a person up on the practice site and shows the name in a label."
4. Keep the builder open. The page shows up in **Pages** and follows the agent's changes.

The agent uses these tools, and you can too:

| Tool | What it does |
|---|---|
| `node tools/check-page.js pages/who-is-it.json` | checks a page without the builder and lists its problems |
| `node tools/try.js "{{a + b}}" '{"a": 1, "b": 2}'` | works out a `{{ }}` value |
| `factory/src/kit.js` | the kit: a small library for scripts that build a page, check it and save it |

Run the install command again after you update Banana Studio.

## 13. When something goes wrong

| What you see | What to do |
|---|---|
| The **Bridge** button stays red | Is Tampermonkey installed and turned on? Click the red button, install the bridge, then reload the builder. If Tampermonkey warns that it can't run scripts, turn on **Allow User Scripts** in its details on the extensions page. |
| A call fails | Click the call inside and read **Details**: the badge shows the status, and the red text says why. Check the address with **Test this call**. A call to another site needs the bridge. |
| A call is sent to a sign-in page | The site wants you signed in. Sign in to that site in the same browser, then try again. |
| The server says `Port 7788 is in use` | Banana Studio is already running, or another program uses that port. Open `http://127.0.0.1:7788` to see which. To start on another port: `BANANA_PORT=7790 npm start`. |
| A page shows problems | The line at the bottom says how many. Click it: the list is under the **JSON** tab. Inside a part, **Details** lists them under **Problems**. |
| "Nothing runs" a component | No event reaches it. Wire an event into its **run** dot, like the button's **clicked** or another component's **done**. |
| The tests can't find a browser | Tell them where it is: `CHROME=/usr/bin/chromium npm test`. |
| You deleted a preset | **Help** tab, then **Bring back the Factory presets**. |
| You deleted a page of your own | Its file was moved to `pages/.trash`. Move it back into `pages/`, remove the date from its name, and reload the builder. |

## 14. Update it, and where to read more

To update:

```bash
git pull
```

Then stop the server with Ctrl+C and start it again with `npm start`. Your pages, exports and libraries are not touched. New presets are added on the next start. If you use the skill, install it again.

Read more:

- [README](../README.md): the reference for everything in short
- [docs/inside-api.md](inside-api.md): how the inside is built, for people who change Banana Studio itself
- `skill/banana-studio/references/`: the page file format, every part and every component
- the **Help** tab in the builder
