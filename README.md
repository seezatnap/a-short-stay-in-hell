# A Short Stay in Hell

[Explore the library](https://a-short-stay-in-hell.seezatnap.com/) in a WebGL 2 browser. Walk the stacks, take the switchback stairs and read any book. There is no assigned volume. The submission box stays in the lobby as a fixture.

## Controls

| Action | Controls |
| --- | --- |
| Walk and sprint | WASD and Shift |
| Look around | Mouse, drag or arrow keys |
| Open a book or use a fixture | Click, E or Space |
| Take the highlighted or open book | T, or B in the reader |
| Reopen a carried book | B |
| Return or throw a carried book | R to return, Q at the railing to throw |
| Open the catalogue | Tab or C |
| Wait, mute, toggle fullscreen | T away from a book, M, F |
| Help and settings | H for help, Esc or P for the menu |

In the reader, use the left and right arrows, A and D, the wheel or a swipe to turn pages. G selects a page, Home and End go to the first and last pages, V switches the spread, Z zooms and C returns to a highlighted match. Press E or Esc to close. On touchscreens, move with the stick and drag the view to look around.

You start on **PRIME**, the exact middle floor. The stairs lead to **PRIME+1** above and **PRIME-1** below. In the catalogue, use these labels or an absolute floor number counting from 00 at the bottom. Existing book addresses and saved locations still work.

You can carry one book. Taking another returns the previous one to its shelf. The lights switch on at 6 AM and off at 10 PM. Books thrown into the chasm reappear at dawn. Each floor wraps after 19 rest areas. There are five aisles between stations, and each aisle has shelves 00 through 94. The balconies across the chasm are scenery.

## Catalogue

Each HELL/1 address specifies a floor, aisle, shelf and slot. It generates a reproducible volume of 410 pages, with 40 lines of 80 printable ASCII characters per page. The browser computes text and addresses locally. Save the complete text as a `.txt` file or the full address as a `.hell` file.

* **Text match** searches books in order of straight-line distance to their spines. Case and spaces matter. A match can span printed lines or pages. Try `HEL` from the starting position. Long phrases can take impractically long to locate this way. The separately labelled verified match provides a book containing the text without claiming it is nearest.
* **Exact book match** inverts one complete volume. Short input is padded on the right with spaces.
* **Guide me** gives walking directions. An address can be far beyond a practical walking distance.

## Development

Use Node.js 24 and npm. Run `npm ci`, then `npm run dev`. Use `npm run build` to type-check and produce the static site in `dist/`. Run `npm run preview` to inspect that build.

```sh
npm test
npx playwright install chromium webkit
npm run test:browser
npm run test:browser -- --webkit --no-bench
```

The browser tests exercise the production bundle, including book generation and downloads, catalogue guidance, rapid stair travel, the daily cycle and touch controls. They save screenshots under `output/browser/`. Set `GAME_URL` to test a deployed build instead of starting the local preview.

## Hosting

The Docker build runs the unit tests, compiles the site, and serves only the static output with an unprivileged nginx process on port 3000. The health check is `/api/health`. Versioned assets are cached for a year and the HTML is revalidated on each visit.

Pushes to `main` build and publish the image. With the repository variable `DEPLOY_ENABLED=true`, GitHub Actions requests that exact commit over SSH. The Droplet runs an installed copy of [the restricted release script](deploy/release.sh) as a forced command. Updates to that script require a separate installation on the host. A failed container health check restores the previous image when available.

The public hostname loads the shared Google Analytics tag with ad features and analytics storage disabled. You can turn it off entirely in Settings. The game processes book files, catalogue searches and locations locally.
