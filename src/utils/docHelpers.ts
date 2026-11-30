import type { Editor } from '@tiptap/react';
import type {
  DocumentBlockSummary,
  DocumentImageRef,
  ImageAlign,
  ImageWrapMode,
  WrapDropPlacement,
} from '../types/editor';

export function extractDocumentImages(editor: Editor | null): DocumentImageRef[] {
  if (!editor) return [];
  const refs: DocumentImageRef[] = [];
  let orderIndex = 1;

  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'answerImage' || node.type.name === 'inlineAnswerImage') {
      const assetId = node.attrs.assetId as string | undefined;
      if (assetId) {
        refs.push({
          assetId,
          orderIndex: orderIndex++,
          sourceType: 'single',
          nodePos: pos,
          displayWidth: node.attrs.displayWidth as number | undefined,
        });
      }
      return false;
    }

    if (node.type.name === 'imageGroup') {
      const assetIds = (node.attrs.assetIds as string[]) || [];
      const groupId = node.attrs.groupId as string | undefined;
      for (const assetId of assetIds) {
        if (assetId) {
          refs.push({
            assetId,
            orderIndex: orderIndex++,
            sourceType: 'group',
            groupId,
            nodePos: pos,
          });
        }
      }
      return false;
    }

    return true;
  });

  return refs;
}

export function extractDocumentBlocks(editor: Editor | null): DocumentBlockSummary[] {
  if (!editor) return [];
  const blocks: DocumentBlockSummary[] = [];
  let pos = 0;
  let imgOrder = 1;

  editor.state.doc.forEach((node, offset, index) => {
    pos = offset;
    const nodeType = node.type.name;

    if (nodeType === 'answerImage') {
      const assetId = (node.attrs.assetId as string) || '';
      blocks.push({
        id: `blk-img-${assetId || index}-${pos}`,
        blockIndex: index,
        pos,
        nodeSize: node.nodeSize,
        type: 'answerImage',
        previewText: (node.attrs.caption as string) || '',
        assetId,
        wrapMode: (node.attrs.wrapMode as ImageWrapMode) || 'block',
        align: (node.attrs.align as ImageAlign) || 'center',
        caption: (node.attrs.caption as string) || '',
        imageOrderIndex: imgOrder++,
      });
      return;
    }

    if (nodeType === 'imageGroup') {
      const assetIds = Array.isArray(node.attrs.assetIds)
        ? (node.attrs.assetIds as string[])
        : [];
      const startOrder = imgOrder;
      imgOrder += assetIds.length;
      blocks.push({
        id: `blk-grp-${String(node.attrs.groupId || index)}`,
        blockIndex: index,
        pos,
        nodeSize: node.nodeSize,
        type: 'imageGroup',
        previewText: (node.attrs.title as string) || '多图图片组',
        assetIds,
        imageOrderIndex: startOrder,
      });
      return;
    }

    // Collect any inline images inside paragraphs
    const inlineImages: Array<{ assetId: string; pos: number; orderIndex: number }> = [];
    node.descendants((child, childOffset) => {
      if (child.type.name === 'inlineAnswerImage' && child.attrs.assetId) {
        inlineImages.push({
          assetId: String(child.attrs.assetId),
          pos: pos + 1 + childOffset,
          orderIndex: imgOrder++,
        });
      }
      return true;
    });

    const rawText = node.textContent.trim();
    const mappedType: DocumentBlockSummary['type'] =
      nodeType === 'heading'
        ? 'heading'
        : nodeType === 'paragraph'
        ? 'paragraph'
        : nodeType === 'bulletList' || nodeType === 'orderedList'
        ? 'list'
        : 'other';

    blocks.push({
      id: `blk-${nodeType}-${index}-${pos}`,
      blockIndex: index,
      pos,
      nodeSize: node.nodeSize,
      type: mappedType,
      headingLevel: nodeType === 'heading' ? Number(node.attrs.level || 3) : undefined,
      previewText: rawText || (inlineImages.length > 0 ? '（含行内图片）' : '空段落'),
      inlineImages: inlineImages.length > 0 ? inlineImages : undefined,
    });
  });

  return blocks;
}

export function countTextCharacters(editor: Editor | null): number {
  if (!editor) return 0;
  const text = editor.getText().replace(/\s+/g, '');
  return text.length;
}

/**
 * Reorders all image assetIds across the entire Tiptap document in place
 * (swapping image slots while keeping prose paragraphs fixed).
 */
export function applyGlobalImageOrderToEditor(
  editor: Editor,
  orderedAssetIds: string[]
): void {
  const { tr } = editor.state;
  let cursor = 0;

  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'answerImage' || node.type.name === 'inlineAnswerImage') {
      if (cursor < orderedAssetIds.length) {
        const nextId = orderedAssetIds[cursor++];
        if (node.attrs.assetId !== nextId) {
          tr.setNodeMarkup(pos, undefined, {
            ...node.attrs,
            assetId: nextId,
          });
        }
      }
      return false;
    }

    if (node.type.name === 'imageGroup') {
      const currentIds = (node.attrs.assetIds as string[]) || [];
      const nextGroupIds = orderedAssetIds.slice(cursor, cursor + currentIds.length);
      cursor += currentIds.length;
      tr.setNodeMarkup(pos, undefined, {
        ...node.attrs,
        assetIds: nextGroupIds,
      });
      return false;
    }

    return true;
  });

  if (tr.docChanged) {
    editor.view.dispatch(tr);
  }
}

/**
 * Moves a specific image asset to a 1-based global order slot (e.g. "移至第 1 张").
 */
export function moveImageToOrderSlot(
  editor: Editor,
  assetId: string,
  targetOrder1Based: number
): boolean {
  const refs = extractDocumentImages(editor);
  const currentIds = refs.map((r) => r.assetId);
  const fromIdx = currentIds.indexOf(assetId);
  if (fromIdx === -1) return false;
  const toIdx = Math.max(0, Math.min(currentIds.length - 1, targetOrder1Based - 1));
  if (fromIdx === toIdx) return false;

  const next = [...currentIds];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  applyGlobalImageOrderToEditor(editor, next);
  return true;
}

/**
 * Moves a top-level Tiptap block from `fromIndex` to target gap `targetGapIndex` (0..childCount).
 * Handles ProseMirror position mapping atomically without losing text or attributes.
 */
export function moveTopLevelBlockToGap(
  editor: Editor,
  fromIndex: number,
  targetGapIndex: number
): boolean {
  const { doc } = editor.state;
  const count = doc.childCount;
  if (fromIndex < 0 || fromIndex >= count) return false;
  const clampedGap = Math.max(0, Math.min(count, targetGapIndex));
  // Moving to the gap immediately before or after itself is a no-op
  if (clampedGap === fromIndex || clampedGap === fromIndex + 1) return false;

  // Compute exact start positions of every top-level child
  const starts: number[] = [];
  let acc = 0;
  for (let i = 0; i < count; i++) {
    starts.push(acc);
    acc += doc.child(i).nodeSize;
  }
  starts.push(acc); // end of doc

  const movingNode = doc.child(fromIndex);
  const fromStart = starts[fromIndex];
  const fromEnd = fromStart + movingNode.nodeSize;
  const rawInsertPos = starts[clampedGap];

  const tr = editor.state.tr;
  if (rawInsertPos > fromStart) {
    // Insert first at higher position, then delete lower position
    tr.insert(rawInsertPos, movingNode);
    tr.delete(fromStart, fromEnd);
  } else {
    // Delete higher position first, then insert at lower position
    tr.delete(fromStart, fromEnd);
    tr.insert(rawInsertPos, movingNode);
  }

  if (tr.docChanged) {
    editor.view.dispatch(tr);
    return true;
  }
  return false;
}

/**
 * Moves any image node (`answerImage` or `inlineAnswerImage`) to a specific
 * top-level block boundary AND updates its wrapMode atomically.
 * Returns { moved: boolean, adjustedWrap?: boolean } so callers can notify if wrap protection kicked in.
 */
export function moveImageToBlockWithWrap(
  editor: Editor,
  sourcePos: number,
  targetBlockIndex: number,
  placement: WrapDropPlacement
): { moved: boolean; wrapProtected?: boolean; finalWrapMode: ImageWrapMode } {
  const { doc, schema } = editor.state;
  const sourceNode = doc.nodeAt(sourcePos);
  if (!sourceNode) {
    return { moved: false, finalWrapMode: 'block' };
  }

  const isSourceInline = sourceNode.type.name === 'inlineAnswerImage';
  const isSourceGroup = sourceNode.type.name === 'imageGroup';
  const count = doc.childCount;
  const clampedTargetIdx = Math.max(0, Math.min(count - 1, targetBlockIndex));
  const targetBlock = doc.child(clampedTargetIdx);

  // Wrap protection: floating beside a heading or another image causes awkward layout;
  // automatically fall back to clean block placement if target is not a text paragraph/list
  let desiredWrap: ImageWrapMode =
    placement === 'float-left' || placement === 'float-right'
      ? placement
      : 'block';
  let wrapProtected = false;

  if (
    !isSourceGroup &&
    (desiredWrap === 'float-left' || desiredWrap === 'float-right') &&
    targetBlock.type.name !== 'paragraph' &&
    targetBlock.type.name !== 'bulletList' &&
    targetBlock.type.name !== 'orderedList'
  ) {
    desiredWrap = 'block';
    wrapProtected = true;
  }

  // Compute top-level starts
  const starts: number[] = [];
  let acc = 0;
  for (let i = 0; i < count; i++) {
    starts.push(acc);
    acc += doc.child(i).nodeSize;
  }
  starts.push(acc);

  // For CSS float-left / float-right to wrap around targetBlock, the floated block sits right BEFORE targetBlock
  const targetGap = placement === 'after' ? clampedTargetIdx + 1 : clampedTargetIdx;
  const rawInsertPos = starts[targetGap];

  let newNode = sourceNode;
  if (!isSourceGroup) {
    const currentWidth = Number(sourceNode.attrs.displayWidth || 420);
    const nextWidth =
      desiredWrap === 'float-left' || desiredWrap === 'float-right'
        ? Math.min(Math.max(currentWidth, 240), 360)
        : isSourceInline
        ? Math.max(currentWidth, 420)
        : currentWidth;

    newNode = schema.nodes.answerImage.create({
      assetId: sourceNode.attrs.assetId,
      wrapMode: desiredWrap,
      align: sourceNode.attrs.align || 'center',
      displayWidth: nextWidth,
      caption: sourceNode.attrs.caption || '',
    });
  }

  const sourceEnd = sourcePos + sourceNode.nodeSize;
  const tr = editor.state.tr;

  // Check if moving a top-level image right to its own position just to change wrapMode
  if (!isSourceInline && (rawInsertPos === sourcePos || rawInsertPos === sourceEnd)) {
    if (!isSourceGroup) {
      tr.setNodeMarkup(sourcePos, undefined, {
        ...sourceNode.attrs,
        wrapMode: desiredWrap,
        displayWidth: newNode.attrs.displayWidth,
      });
      if (tr.docChanged) {
        editor.view.dispatch(tr);
        return { moved: true, wrapProtected, finalWrapMode: desiredWrap };
      }
    }
    return { moved: false, wrapProtected, finalWrapMode: desiredWrap };
  }

  if (rawInsertPos >= sourceEnd) {
    tr.insert(rawInsertPos, newNode);
    tr.delete(sourcePos, sourceEnd);
  } else {
    tr.delete(sourcePos, sourceEnd);
    const mappedInsert = tr.mapping.map(rawInsertPos);
    tr.insert(mappedInsert, newNode);
  }

  if (tr.docChanged) {
    editor.view.dispatch(tr);
    return { moved: true, wrapProtected, finalWrapMode: desiredWrap };
  }

  return { moved: false, wrapProtected, finalWrapMode: desiredWrap };
}

/**
 * Updates wrapMode of a standalone block image at a given pos directly (used from Side Outline).
 */
export function updateBlockImageWrapMode(
  editor: Editor,
  pos: number,
  wrapMode: ImageWrapMode
): void {
  const node = editor.state.doc.nodeAt(pos);
  if (!node || node.type.name !== 'answerImage') return;
  const currentWidth = Number(node.attrs.displayWidth || 420);
  const adjustedWidth =
    wrapMode === 'float-left' || wrapMode === 'float-right'
      ? Math.min(currentWidth, 380)
      : currentWidth;
  const tr = editor.state.tr.setNodeMarkup(pos, undefined, {
    ...node.attrs,
    wrapMode,
    displayWidth: adjustedWidth,
  });
  editor.view.dispatch(tr);
}

/**
 * Smoothly scrolls the editor viewport to a node at `pos`.
 */
export function scrollToEditorPos(editor: Editor | null, pos: number): void {
  if (!editor) return;
  try {
    const dom = editor.view.nodeDOM(pos);
    if (dom instanceof HTMLElement) {
      dom.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const domAt = editor.view.domAtPos(Math.min(pos + 1, editor.state.doc.content.size));
    const el =
      domAt.node instanceof HTMLElement
        ? domAt.node
        : domAt.node.parentElement;
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  } catch {
    // ignore invalid pos
  }
}

/**
 * Deletes a specific assetId from wherever it lives in the Tiptap document.
 */
export function removeAssetFromEditor(editor: Editor, targetAssetId: string): void {
  const { tr } = editor.state;
  const deletions: Array<{ from: number; to: number }> = [];

  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'answerImage' || node.type.name === 'inlineAnswerImage') {
      if (node.attrs.assetId === targetAssetId) {
        deletions.push({ from: pos, to: pos + node.nodeSize });
      }
      return false;
    }

    if (node.type.name === 'imageGroup') {
      const ids = (node.attrs.assetIds as string[]) || [];
      if (ids.includes(targetAssetId)) {
        const remaining = ids.filter((id) => id !== targetAssetId);
        if (remaining.length === 0) {
          deletions.push({ from: pos, to: pos + node.nodeSize });
        } else {
          tr.setNodeMarkup(pos, undefined, {
            ...node.attrs,
            assetIds: remaining,
          });
        }
      }
      return false;
    }

    return true;
  });

  for (let i = deletions.length - 1; i >= 0; i--) {
    const mappedFrom = tr.mapping.map(deletions[i].from);
    const mappedTo = tr.mapping.map(deletions[i].to);
    tr.delete(mappedFrom, mappedTo);
  }

  if (tr.docChanged) {
    editor.view.dispatch(tr);
  }
}
