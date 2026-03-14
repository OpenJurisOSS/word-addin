import type { DocumentSnapshot } from "../../shared/types";

async function withTrackedEdits(
  trackEdits: boolean,
  mutate: (context: Word.RequestContext) => void | Promise<void>
) {
  await Word.run(async (context) => {
    const document = context.document;
    document.load("changeTrackingMode");
    await context.sync();

    if (trackEdits && document.changeTrackingMode === Word.ChangeTrackingMode.off) {
      document.changeTrackingMode = Word.ChangeTrackingMode.trackAll;
      await context.sync();
    }

    await mutate(context);
    await context.sync();
  });
}

export async function getDocumentSnapshot(): Promise<DocumentSnapshot> {
  return Word.run(async (context) => {
    const document = context.document;
    const selection = document.getSelection();
    const body = document.body;

    document.load("changeTrackingMode");
    selection.load("text");
    body.load("text");
    await context.sync();

    return {
      selectionText: selection.text || "",
      documentText: body.text || "",
      changeTrackingMode: String(document.changeTrackingMode || "unknown")
    };
  });
}

export async function replaceSelection(text: string, trackEdits: boolean) {
  await withTrackedEdits(trackEdits, async (context) => {
    context.document.getSelection().insertText(text, Word.InsertLocation.replace);
  });
}

export async function insertAfterSelection(text: string, trackEdits: boolean) {
  await withTrackedEdits(trackEdits, async (context) => {
    context.document
      .getSelection()
      .insertText(`\n${text}`, Word.InsertLocation.after);
  });
}

export async function appendToDocument(text: string, trackEdits: boolean) {
  await withTrackedEdits(trackEdits, async (context) => {
    context.document.body.insertText(`\n\n${text}`, Word.InsertLocation.end);
  });
}

export async function clearSelection() {
  await Word.run(async (context) => {
    const selection = context.document.getSelection();
    selection.select(Word.SelectionMode.end);
    await context.sync();
  });
}

async function trySelectFirstMatch(
  context: Word.RequestContext,
  anchorText: string
): Promise<boolean> {
  const results = context.document.body.search(anchorText, {
    matchCase: false,
    matchWholeWord: false,
    ignorePunct: true,
    ignoreSpace: true
  });
  results.load("items");
  await context.sync();

  if (!results.items.length) {
    return false;
  }

  results.items[0].select();
  await context.sync();
  return true;
}

export async function jumpToAnchorText(anchorText: string) {
  const compact = anchorText.replace(/\s+/g, " ").trim();
  if (!compact) {
    throw new Error("No anchor text was provided.");
  }

  await Word.run(async (context) => {
    const exactFound = await trySelectFirstMatch(context, compact);
    if (exactFound) {
      return;
    }

    const shorter = compact.split(/\s+/).slice(0, 12).join(" ").trim();
    const shortenedFound = await trySelectFirstMatch(context, shorter);
    if (shortenedFound) {
      return;
    }

    throw new Error("Could not find the referenced text in the current document.");
  });
}
