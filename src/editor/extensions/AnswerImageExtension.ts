import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { AnswerImageNodeView } from '../components/AnswerImageNodeView';

export const AnswerImage = Node.create({
  name: 'answerImage',

  group: 'block',

  atom: true,

  draggable: true,

  selectable: true,

  addAttributes() {
    return {
      assetId: {
        default: null,
      },
      wrapMode: {
        default: 'block',
      },
      align: {
        default: 'center',
      },
      displayWidth: {
        default: 480,
      },
      caption: {
        default: '',
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="answer-image"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'answer-image' })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(AnswerImageNodeView);
  },
});

export const InlineAnswerImage = Node.create({
  name: 'inlineAnswerImage',

  group: 'inline',

  inline: true,

  atom: true,

  draggable: true,

  selectable: true,

  addAttributes() {
    return {
      assetId: {
        default: null,
      },
      displayWidth: {
        default: 180,
      },
      caption: {
        default: '',
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-type="inline-answer-image"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'span',
      mergeAttributes(HTMLAttributes, { 'data-type': 'inline-answer-image' }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(AnswerImageNodeView);
  },
});
