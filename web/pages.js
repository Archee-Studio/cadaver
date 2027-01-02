const upload = [
  "Is my drawing uploaded?",
  "No. cadaver runs inside this page, and the page can only connect to its own address. Your drawing stays on your computer.",
];
const versions = [
  "Which files open?",
  "DWG from R10 to the 2018 format, and DXF from R12 to 2018, as text or binary. A DWG with a password needs the command line.",
];
const price = ["What does it cost?", "Nothing, and there is no account. cadaver is open source."];
const check = [
  "Will the copy be exact?",
  "Most of it. Some custom objects and dynamic block data can be left out, so keep the original and check the copy in your CAD program.",
];
const letters =
  "Text is drawn in one built-in font for Latin letters. Others, such as Vietnamese, Chinese and Cyrillic, show as a dash. The command line can use your own fonts.";
const many = (from, to) => [
  "How do I convert many files?",
  `Install cadaver, then run <code>cadaver convert plan.${from} plan.${to} ${to}</code> for each one.`,
];

export const site = "https://cadaver.archee.studio";
export const pages = [
  {
    path: "",
    link: "DWG in the browser",
    title: "cadaver DWG: open a DWG or DXF in your browser",
    about: "Open, measure and convert DWG and DXF drawings in your browser. Nothing is uploaded.",
    line: "open a DWG or DXF in your browser.",
    pick: "open a drawing",
    help: [upload, versions, check, price],
  },
  {
    path: "dwg-viewer",
    link: "DWG viewer",
    title: "Free DWG viewer: open a DWG online | cadaver DWG",
    about: "Open a DWG file online without AutoCAD. See layers, measure and turn 3D models. Free, no account, nothing is uploaded.",
    line: "free DWG viewer. open a DWG online.",
    pick: "open a DWG",
    help: [
      [
        "How do I open a DWG without AutoCAD?",
        "Press “open a DWG” or drop the file on this page. You can zoom, hide layers and measure. A 3D drawing opens in 3D.",
      ],
      upload,
      versions,
      ["Does it work on a Mac?", "Yes. It needs only a browser."],
      ["Does it show every layout?", "No. It shows model space. The command line plots any layout by name."],
      ["Which letters can it show?", letters],
      price,
    ],
  },
  {
    path: "dxf-viewer",
    link: "DXF viewer",
    title: "Free DXF viewer: open a DXF online | cadaver DWG",
    about: "Open a DXF file online. See layers, measure and save it as DWG or PDF. Free, no account, nothing is uploaded.",
    line: "free DXF viewer. open a DXF online.",
    pick: "open a DXF",
    help: [
      [
        "How do I open a DXF file?",
        "Press “open a DXF” or drop the file on this page. You can zoom, hide layers, measure, and save it as DWG or PDF.",
      ],
      upload,
      versions,
      ["Which letters can it show?", letters],
      price,
    ],
  },
  {
    path: "dwg-to-dxf",
    link: "DWG to DXF",
    title: "DWG to DXF converter, free and online | cadaver DWG",
    about: "Convert a DWG to DXF in your browser. Free, no account, no AutoCAD, nothing is uploaded.",
    line: "DWG to DXF converter.",
    pick: "open a DWG",
    save: "dxf",
    help: [
      ["How do I convert DWG to DXF?", "Open the DWG here, look it over, then press “save DXF”."],
      ["Which DXF do I get?", "A text DXF in the 2018 format, with its layers, blocks and layouts."],
      check,
      upload,
      versions,
      many("dwg", "dxf"),
      price,
    ],
  },
  {
    path: "dwg-to-pdf",
    link: "DWG to PDF",
    title: "DWG to PDF converter, free and online | cadaver DWG",
    about: "Convert a DWG to a vector PDF in your browser. Free, no account, no AutoCAD, nothing is uploaded.",
    line: "DWG to PDF converter.",
    pick: "open a DWG",
    save: "pdf",
    help: [
      ["How do I convert DWG to PDF?", "Open the DWG here, look it over, then press “save PDF”."],
      [
        "Which PDF do I get?",
        "One A3 page with the whole of model space fitted to it, so it is not to scale. Lines stay sharp at any zoom.",
      ],
      [
        "How do I plot a layout?",
        "Install cadaver, then run <code>cadaver convert plan.dwg sheet.pdf pdf --layout Layout1</code>.",
      ],
      ["Which letters can it show?", letters],
      upload,
      versions,
      price,
    ],
  },
  {
    path: "dwg-to-glb",
    link: "DWG to GLB",
    title: "DWG to GLB converter, free and online | cadaver DWG",
    about: "Turn a 3D DWG into a GLB model in your browser. Free, no account, no AutoCAD, nothing is uploaded.",
    line: "DWG to GLB converter.",
    pick: "open a DWG",
    save: "glb",
    help: [
      ["How do I convert DWG to GLB?", "Open a 3D DWG here, turn it around, then press “save GLB”."],
      ["What goes into the GLB?", "The solids, meshes and 3D faces. Lines, text and dimensions stay out, so a flat drawing has no GLB."],
      ["Where can I use a GLB?", "In Blender, in game engines and on web pages."],
      upload,
      versions,
      many("dwg", "glb"),
      price,
    ],
  },
];

const plain = (text) => text.replace(/<[^>]+>/g, "");
const address = (page) => `${site}/${page.path}`;

export function write(html, page) {
  const data = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "cadaver DWG",
    url: address(page),
    description: plain(page.about),
    applicationCategory: "DesignApplication",
    operatingSystem: "Any",
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    sameAs: "https://github.com/Archee-Studio/cadaver",
  };
  const help = page.help.map(([ask, answer]) => `<h2>${ask}</h2><p>${answer}</p>`).join("");
  const links = pages
    .filter((other) => other !== page)
    .map((other) => `<a href="/${other.path}">${other.link}</a>`)
    .join("");
  const set = (name, value) => [name, { element: (e) => void e.setAttribute("content", value) }];
  return new HTMLRewriter()
    .on("title", { element: (e) => void e.setInnerContent(page.title) })
    .on(...set("meta[name=description]", page.about))
    .on(...set('meta[property="og:title"]', page.title))
    .on(...set('meta[property="og:url"]', address(page)))
    .on("link[rel=canonical]", { element: (e) => void e.setAttribute("href", address(page)) })
    .on("script[type='application/ld+json']", {
      element: (e) => void e.setInnerContent(JSON.stringify(data), { html: true }),
    })
    .on("h1", { element: (e) => void e.setInnerContent(page.line) })
    .on("#pick", { element: (e) => void e.setInnerContent(page.pick) })
    .on("#take", {
      element(e) {
        if (!page.save) return void e.remove();
        e.setAttribute("data-k", page.save);
        e.setInnerContent(`save ${page.save.toUpperCase()}`);
      },
    })
    .on("#help", { element: (e) => void e.setInnerContent(`${help}<p class="links">${links}</p>`, { html: true }) })
    .transform(html);
}

export const sitemap = () =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${pages
    .map((page) => `<url><loc>${address(page)}</loc></url>`)
    .join("")}</urlset>\n`;

export const robots = () => `User-agent: *\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n`;

export const llms = () =>
  `# cadaver DWG\n\n> ${pages[0].about} It is also a command-line tool, a library and a plugin for coding agents, open source and written in Blood.\n\n## Install\n\n- macOS and Linux: \`brew install archee-studio/tap/cadaver\`. The Homebrew formula named only \`cadaver\` is a different program.\n- Windows: \`scoop bucket add archee https://github.com/Archee-Studio/scoop-bucket\`, then \`scoop install archee/cadaver\`\n\n## Pages\n\n${pages
    .map((page) => `- [${page.link}](${address(page)}): ${page.about}`)
    .join("\n")}\n\n## Source\n\n- [GitHub](https://github.com/Archee-Studio/cadaver)\n- [Known limits](https://github.com/Archee-Studio/cadaver/blob/main/docs/dev/release.md#known-limits)\n`;
