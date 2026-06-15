/**
 * scripts/docs/planner.js
 * Build upload plans by walking the docs directory tree.
 */

const fs = require("node:fs");
const path = require("node:path");

const { DOCS_ROOT } = require("./constants");
const { toPosix, isMarkdownFile, isReadme } = require("./utils");

/**
 * Recursively build a list of documents for one directory.
 *
 * For nested dirs (all dirs except collection root): returns a parent doc node for the directory.
 * For collection-root dirs: creates doc only when README exists.
 *
 * @param {string} directoryPath
 * @param {string} relativeDir
 * @param {string} collectionName
 * @param {string[] | null} parentTitlePath
 * @param {boolean} isCollectionRoot
 * @returns {import("./types").DirectoryPlan}
 */
function buildDirectoryPlan(
  directoryPath,
  relativeDir,
  collectionName,
  parentTitlePath = [],
  isCollectionRoot,
) {
  const safeParentTitlePath = parentTitlePath || [];
  const entries = fs
    .readdirSync(directoryPath, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name));

  const files = entries.filter(
    (entry) => entry.isFile() && isMarkdownFile(entry.name),
  );
  const subdirs = entries.filter((entry) => entry.isDirectory());
  const readme = files.find((entry) => isReadme(entry.name)) || null;
  const fileDocs = files.filter((entry) => !isReadme(entry.name));

  const dirTitle = path.basename(directoryPath);

  // Compute childParentTitlePath BEFORE recursing into subdirs so that the full
  // title hierarchy is preserved for all descendant documents.
  //
  // For collection-root dirs: include dirTitle only when a README exists (which
  // creates the top-level collection document). Without a README the root itself
  // has no document, so children are parented to the collection root.
  //
  // For nested dirs: always include dirTitle. If the directory turns out to be
  // completely empty (no files AND no child docs) it will not create a doc and
  // childDirPlans will be empty, so no incorrectly-parented docs are produced.
  const childParentTitlePath = isCollectionRoot
    ? readme
      ? [dirTitle]
      : []
    : [...safeParentTitlePath, dirTitle];

  const childDirPlans = [];
  let hasChildDocs = false;
  const childDirParentTitlePath = isCollectionRoot
    ? [...safeParentTitlePath]
    : [...safeParentTitlePath, path.basename(directoryPath)];

  for (const dir of subdirs) {
    const subDirPath = path.join(directoryPath, dir.name);
    const subDirRelative = toPosix(path.join(relativeDir, dir.name));

    const childPlan = buildDirectoryPlan(
      subDirPath,
      subDirRelative,
      collectionName,
      childParentTitlePath,
      false,
    );

    if (childPlan.hasDocs) {
      hasChildDocs = true;
      childDirPlans.push(...childPlan.docs);
    }
  }

  const hasMarkdown = Boolean(fileDocs.length || readme || hasChildDocs);
  const shouldCreateDirectoryDoc =
    (!isCollectionRoot && hasMarkdown) || (isCollectionRoot && Boolean(readme));
  const docs = [];
  let nextParentTitlePath = [...safeParentTitlePath];

  if (shouldCreateDirectoryDoc) {
    const docTextPath = readme ? path.join(directoryPath, readme.name) : null;
    const docText = docTextPath ? fs.readFileSync(docTextPath, "utf8") : "";
    const dirDocumentId = `${toPosix(relativeDir)}/README.md`;
    const docTitlePath = [...safeParentTitlePath, dirTitle];

    docs.push({
      title: dirTitle,
      documentId: dirDocumentId,
      text: docText,
      collection: collectionName,
      titlePath: docTitlePath,
      sourcePath: docTextPath,
    });

    nextParentTitlePath = docTitlePath;
  }

  for (const file of fileDocs) {
    const abs = path.join(directoryPath, file.name);
    const title = path.basename(file.name, path.extname(file.name));

    docs.push({
      title,
      documentId: toPosix(path.join(relativeDir, file.name)),
      text: fs.readFileSync(abs, "utf8"),
      collection: collectionName,
      titlePath: [...nextParentTitlePath, title],
      sourcePath: abs,
    });
  }

  for (const doc of childDirPlans) {
    docs.push(doc);
  }

  return {
    docs,
    hasDocs: shouldCreateDirectoryDoc || hasMarkdown,
  };
}

/**
 * Build the full local docs sync plan from /docs.
 *
 * @returns {import("./types").UploadPlan}
 */
function buildPlan() {
  const entries = fs
    .readdirSync(DOCS_ROOT, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name));

  /** @type {import("./types").PlannedDoc[]} */
  const collectionDocs = [];
  /** @type {import("./types").PlannedDoc[]} */
  const rootDocs = [];
  const collectionsToProcess = [];

  for (const entry of entries) {
    const abs = path.join(DOCS_ROOT, entry.name);

    if (entry.isDirectory()) {
      const dirPlan = buildDirectoryPlan(abs, entry.name, entry.name, [], true);

      if (dirPlan.hasDocs) {
        collectionsToProcess.push(entry.name);
        collectionDocs.push(...dirPlan.docs);
      }
      continue;
    }

    if (!entry.isFile() || !isMarkdownFile(entry.name)) {
      continue;
    }

    const title = path.basename(entry.name, path.extname(entry.name));
    rootDocs.push({
      title,
      documentId: toPosix(entry.name),
      text: fs.readFileSync(abs, "utf8"),
      collection: null,
      titlePath: [title],
      sourcePath: abs,
    });
  }

  return {
    collectionsToProcess: [...new Set(collectionsToProcess)],
    collectionDocs,
    rootDocs,
  };
}

module.exports = {
  buildDirectoryPlan,
  buildPlan,
};
