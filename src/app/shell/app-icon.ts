import type { FeatureId, HomeFolderId } from '../../features/feature-definitions.ts';

import { defineComponent, h, type PropType } from 'vue';

export type AppIconName = FeatureId | HomeFolderId | 'dynamic-learner';
type AppIconFormat = 'webp' | 'png' | 'gif';

function appIconUrl(name: AppIconName, format: AppIconFormat): string {
  return new URL(`assets/app-icons/${format}/${name}.${format}`, document.baseURI).href;
}

export const AppIcon = defineComponent({
  name: 'AppIcon',
  props: {
    name: { type: String as PropType<AppIconName>, required: true },
    imageClass: { type: String, default: '' },
    lazy: Boolean,
  },
  setup(props) {
    return () => h('picture', { class: 'app-icon-picture' }, [
      h('source', { type: 'image/webp', srcset: appIconUrl(props.name, 'webp') }),
      h('source', { type: 'image/png', srcset: appIconUrl(props.name, 'png') }),
      h('img', {
        class: props.imageClass,
        src: appIconUrl(props.name, 'gif'),
        loading: props.lazy ? 'lazy' : 'eager',
        decoding: 'async',
        width: 256,
        height: 256,
        alt: '',
        'aria-hidden': 'true',
      }),
    ]);
  },
});
