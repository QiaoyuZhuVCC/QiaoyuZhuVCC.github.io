const page = document.documentElement;
const sectionNav = document.querySelector(".section-nav");
const navItems = Array.from(sectionNav.querySelectorAll("a"), link => ({
  link,
  section: document.querySelector(link.hash)
}));

let activatedLink = null;

function restoreLinkHover() {
  activatedLink?.element.classList.remove("suppress-hover");
  activatedLink = null;
}

function handleLinkActivation(event) {
  const element = event.target.closest('a[target="_blank"], a[href^="mailto:"]');
  if (!element || element === activatedLink?.element) return;
  restoreLinkHover();
  activatedLink = { element, x: event.clientX, y: event.clientY };
  element.classList.add("suppress-hover");
}

function handlePointerChange(event) {
  if (!activatedLink || event.buttons || event.pointerType === "touch") return;
  const { element, x, y } = activatedLink;
  const samePoint = event.clientX === x && event.clientY === y;
  if (!element.contains(event.target) || !samePoint || event.movementX || event.movementY) {
    restoreLinkHover();
  }
}

document.addEventListener("pointerdown", handleLinkActivation);
document.addEventListener("click", handleLinkActivation);
for (const type of ["pointerover", "pointermove", "pointerout"]) {
  document.addEventListener(type, handlePointerChange);
}

sectionNav.addEventListener("click", event => {
  if (!event.target.closest("a")) return;
  page.classList.add("nav-scroll");
  requestAnimationFrame(() => page.classList.remove("nav-scroll"));
});

function currentSectionLink() {
  const navBottom = sectionNav.getBoundingClientRect().bottom;
  const atBottom = window.scrollY + window.innerHeight >= page.scrollHeight - 1;
  let active = navItems[0].link;

  for (const { link, section } of navItems) {
    const top = section.getBoundingClientRect().top;
    if (atBottom && link.hash === location.hash && top >= navBottom) return link;
    if (top <= navBottom + 32) active = link;
  }

  return atBottom && window.scrollY > 0 ? navItems[navItems.length - 1].link : active;
}

function updateSectionNav() {
  const current = sectionNav.querySelector("[aria-current]");
  const next = currentSectionLink();
  if (current === next) return;
  current?.removeAttribute("aria-current");
  next.setAttribute("aria-current", "location");
}

window.addEventListener("scroll", updateSectionNav, { passive: true });
for (const type of ["hashchange", "resize", "pageshow"]) {
  window.addEventListener(type, updateSectionNav);
}
updateSectionNav();

function showDialog(trigger) {
  const dialog = document.getElementById(trigger.getAttribute("aria-controls"));
  const scrollbarWidth = window.innerWidth - page.clientWidth;
  document.body.style.paddingRight = `${scrollbarWidth}px`;
  document.body.style.overflow = "hidden";
  dialog.showModal();
}

for (const dialog of document.querySelectorAll("dialog")) {
  const media = dialog.querySelector("img, iframe");
  dialog.addEventListener("click", event => {
    if (event.target === dialog || event.target.closest(".dialog-close, #image-modal-content")) {
      dialog.close();
    }
  });
  dialog.addEventListener("close", () => {
    media?.removeAttribute("src");
    document.body.style.overflow = "";
    document.body.style.paddingRight = "";
  });
}

function cacheFigureRender(image) {
  if (!image.naturalWidth) return;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) return;

  canvas.setAttribute("aria-hidden", "true");
  function draw() {
    const width = image.clientWidth * window.devicePixelRatio;
    if (!width || (canvas.isConnected && width <= canvas.width)) return;
    canvas.width = Math.min(image.naturalWidth, Math.ceil(Math.max(4 * image.clientWidth, 2 * width)));
    canvas.height = Math.round(canvas.width * image.naturalHeight / image.naturalWidth);
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    if (!canvas.isConnected) image.before(canvas);
  }

  draw();
  window.addEventListener("resize", draw);
  canvas.addEventListener("contextlost", () => {
    window.removeEventListener("resize", draw);
    canvas.remove();
  });
}

for (const image of document.querySelectorAll("img[data-cache-render]")) {
  if (image.complete) cacheFigureRender(image);
  else image.addEventListener("load", () => cacheFigureRender(image), { once: true });
}

const imagePreview = document.getElementById("image-modal-content");

for (const link of document.querySelectorAll(".publication-teaser")) {
  link.addEventListener("click", event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    imagePreview.src = link.href;
    imagePreview.alt = link.querySelector("img").alt;
    showDialog(link);
  });
}

const videoPlayer = document.getElementById("video-player");

for (const button of document.querySelectorAll(".video-link")) {
  button.addEventListener("click", () => {
    videoPlayer.src = `https://drive.google.com/file/d/${button.dataset.videoId}/preview?autoplay=1`;
    showDialog(button);
  });
}

const bibtexTitle = document.getElementById("bibtex-title");
const bibtexContent = document.getElementById("bibtex-content");
const copyStatus = document.getElementById("copy-status");

for (const button of document.querySelectorAll(".bibtex-link")) {
  button.addEventListener("click", () => {
    const source = button.closest("article").querySelector("pre");
    bibtexTitle.textContent = button.dataset.paperTitle + " Bibtex";
    bibtexContent.textContent = source.textContent.trim();
    copyStatus.textContent = "";
    showDialog(button);
  });
}

document.getElementById("copy-button").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(bibtexContent.textContent);
  } catch {
    const selection = window.getSelection();
    selection.selectAllChildren(bibtexContent);
    if (!document.execCommand("copy")) {
      copyStatus.textContent = "Please copy the selected text.";
      return;
    }
    selection.removeAllRanges();
  }
  copyStatus.textContent = "Copied!";
});

// Measure and print a separate copy. Leave the live page, scroll and links intact.
(() => {
  const layout = document.querySelector("body > .layout");
  function prepare(doc) {
    const copy = doc.createElement("div");
    copy.className = "pdf-copy";
    const paper = doc.createElement("style");
    paper.media = "print";
    const sheet = doc.importNode(layout, true);
    for (const el of sheet.querySelectorAll("[id]")) el.id = "pdf-" + el.id;
    for (const el of sheet.querySelectorAll("[aria-labelledby]")) {
      el.setAttribute("aria-labelledby", el.getAttribute("aria-labelledby")
        .split(/\s+/).map(id => "pdf-" + id).join(" "));
    }
    for (const a of sheet.querySelectorAll("a[href]")) a.removeAttribute("href");
    for (const canvas of sheet.querySelectorAll(".publication-teaser canvas")) canvas.remove();
    for (const image of sheet.querySelectorAll("img")) image.loading = "eager";
    copy.append(sheet);
    doc.body.append(copy);

    function measure() {
      // Align the widest profile line to the left margin using the current font.
      const profile = sheet.querySelector(".profile");
      const range = doc.createRange();
      range.selectNodeContents(profile.querySelector("div"));
      const lines = [...range.getClientRects()].filter(r => r.width > 0 && r.width < profile.clientWidth);
      const left = Math.min(profile.querySelector(".portrait").getBoundingClientRect().left,
        ...lines.map(r => r.left));
      sheet.style.setProperty("--profile-shift", Math.round(sheet.getBoundingClientRect().left - left) + "px");
      const height = Math.ceil(sheet.getBoundingClientRect().height) + 1;
      paper.textContent = `@page { size: 1300px ${height}px; margin: 0; }`;
    }
    measure();
    doc.head.append(paper);
    return { measure, remove() { copy.remove(); paper.remove(); } };
  }

  // Browser menu printing cannot be redirected by a page.
  let removeCopy;
  window.addEventListener("beforeprint", () => {
    removeCopy?.();
    removeCopy = prepare(document).remove;
  });
  window.addEventListener("afterprint", () => {
    removeCopy?.();
    removeCopy = null;
  });

  // Keyboard printing uses a separate document. Never focus it or scroll the host.
  let frame;
  async function printSeparately() {
    if (frame) return;
    const host = document.createElement("iframe");
    frame = host;
    host.className = "print-frame";
    host.tabIndex = -1;
    host.setAttribute("aria-hidden", "true");
    document.body.append(host);
    const win = host.contentWindow;
    const doc = win.document;
    function close() {
      host.remove();
      if (frame === host) frame = null;
    }
    try {
      doc.title = document.title;
      doc.documentElement.lang = document.documentElement.lang;
      const css = doc.createElement("link");
      css.rel = "stylesheet";
      css.href = document.querySelector('link[rel="stylesheet"][href*="site.css"]').href;
      await new Promise((resolve, reject) => {
        css.onload = resolve;
        css.onerror = reject;
        doc.head.append(css);
      });
      const sheet = prepare(doc);
      await Promise.all([...doc.images].map(image => image.complete ? null :
        new Promise(resolve => {
          image.addEventListener("load", resolve, {once: true});
          image.addEventListener("error", resolve, {once: true});
        })));
      await doc.fonts.ready;
      // Measure again if the image dimensions or fonts changed during loading.
      sheet.measure();
      win.addEventListener("afterprint", () => setTimeout(close, 0), {once: true});
      win.print();
    } catch (error) {
      close();
      console.warn("Separate printing unavailable", error);
      window.print();
    }
  }

  document.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.altKey || event.shiftKey ||
        !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "p") return;
    event.preventDefault();
    if (!event.repeat) printSeparately();
  });
})();
