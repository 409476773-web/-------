import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { ImageGroupNodeView } from '../components/ImageGroupNodeView';

export const ImageGroup = Node.create({
  name: 'imageGroup',

  group: 'block',

  atom: true,

  draggable: true,

  selectable: true,

  addAttributes() {
    return {
      groupId: {
        default: null,
      },
      assetIds: {
        default: [],
      },
      title: {
        default: '多图图片组',
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="image-group"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'image-group' })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ImageGroupNodeView);
  },
});
