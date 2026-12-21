// Shared by the browser registry and webpack build; keep this data browser-neutral.
import type { PageMetadataOverrides } from '../core/metadata.ts';

export type FeatureId = 'calculator' | 'notebook' | 'todo-list' | 'solve-it-grid' | 'index-cards' | 'word-search' | 'crossword' | 'guide' | 'knowledge-check' | 'regular-expression' | 'finite-automata' | 'transition-graph' | 'context-free-grammar' | 'pushdown-automata' | 'turing-machine' | 'post-machine' | 'periodic-table' | 'atomic-editor';
export type FeatureGroup = 'tools' | 'work' | 'study' | 'master';
export const featureGroups: readonly { id: FeatureGroup; label: string }[] = [
  { id: 'tools', label: 'Tools' },
  { id: 'work', label: 'Work' },
  { id: 'study', label: 'Study' },
  { id: 'master', label: 'Master' },
];

// Folders organize app routes and home cards, but have no app renderer or version.
export type HomeFolderId = 'formal-languages' | 'chemistry';

export interface HomeFolderDefinition {
  id: HomeFolderId;
  image?: string;
  group: FeatureGroup;
  label: string;
  description: string;
}

// Register production folders here when they have applications to organize.
export const homeFolderDefinitions: readonly HomeFolderDefinition[] = [
  { id: 'formal-languages', group: 'tools', label: 'Formal Languages',
    image: 'assets/app-icons/webp/formal-languages.webp',
    description: 'Explore formal languages, computational models, and their algorithms.' },
  { id: 'chemistry', group: 'tools', label: 'Chemistry',
    image: 'assets/app-icons/webp/chemistry.webp',
    description: 'Explore the periodic table, chemical elements, and atomic structure.' },
];

export function homeFolderPath(id: string): `/${string}/` {
  return `/${id}/`;
}

export interface FeatureDefinition {
  hidden?: boolean;
  id: FeatureId;
  group: FeatureGroup;
  homeFolder?: HomeFolderId;
  label: string;
  version: `${number}.${number}.${number}`;
  path: `/${string}/`;
  icon: string;
  image?: string;
  description: string;
  metadata?: PageMetadataOverrides;
}

const featureEntries: readonly Omit<FeatureDefinition, 'path'>[] = [
  {
    id: 'regular-expression', label: 'Regular Expression', icon: 'regular-expression',
    group: 'tools', homeFolder: 'formal-languages', version: '1.1.3',
    image: 'assets/app-icons/webp/regular-expression.webp',
    description: 'Build formal regular expressions, explore their syntax, and test words for membership.',
  },
  {
    id: 'finite-automata', label: 'Finite Automata', icon: 'finite-automata',
    group: 'tools', homeFolder: 'formal-languages', version: '1.3.0',
    image: 'assets/app-icons/webp/finite-automata.webp',
    description: 'Draw deterministic finite automata, inspect transitions, and trace words through states.',
  },
  {
    id: 'transition-graph', label: 'Transition Graph', icon: 'transition-graph',
    group: 'tools', homeFolder: 'formal-languages', version: '1.3.0',
    image: 'assets/app-icons/webp/transition-graph.webp',
    description: 'Draw nondeterministic word-labeled graphs and explore accepting paths.',
  },
  {
    id: 'context-free-grammar', label: 'Context-Free Grammar', icon: 'context-free-grammar',
    group: 'tools', homeFolder: 'formal-languages', version: '1.2.0',
    image: 'assets/app-icons/webp/context-free-grammar.webp',
    description: 'Write grammar productions, analyze symbols, and explore derivations and parse trees.',
  },
  {
    id: 'pushdown-automata', label: 'Pushdown Automata', icon: 'pushdown-automata',
    group: 'tools', homeFolder: 'formal-languages', version: '1.2.0',
    image: 'assets/app-icons/webp/pushdown-automata.webp',
    description: 'Build deterministic, nondeterministic and two-stack pushdown machines and explore their execution.',
  },
  {
    id: 'post-machine', label: 'Post Machine', icon: 'post-machine',
    group: 'tools', homeFolder: 'formal-languages', version: '1.2.0',
    image: 'assets/app-icons/webp/post-machine.webp',
    description: 'Build FIFO-store instruction machines and step through their execution.',
  },
  {
    id: 'turing-machine', label: 'Turing Machine', icon: 'turing-machine',
    group: 'tools', homeFolder: 'formal-languages', version: '1.2.0',
    image: 'assets/app-icons/webp/turing-machine.webp',
    description: 'Explore deterministic Turing machines with a writable tape, explicit halts and execution traces.',
  },
  {
    id: 'periodic-table', label: 'Periodic Table', icon: 'periodic-table',
    group: 'tools', homeFolder: 'chemistry', version: '1.3.0',
    image: 'assets/app-icons/webp/periodic-table.webp',
    description: 'Explore periodic trends, inspect electron shells, and compare elements.',
  },
  {
    id: 'atomic-editor', label: 'Atomic Editor', icon: 'atomic-editor',
    group: 'tools', homeFolder: 'chemistry', version: '1.0.0',
    image: 'assets/app-icons/webp/atomic-editor.webp',
    description: 'Build and inspect atoms and ionic compounds in Text, Bohr, and Lewis dot views.',
  },
  {
    id: 'calculator', label: 'Calculator', icon: 'calculator',
    group: 'tools',
    version: '1.9.5',
    image: 'assets/app-icons/webp/calculator.webp',
    description: 'A scientific calculator for expressions and functions.',
    metadata: {
      keywords: ['calculator', 'scientific calculator', 'arithmetic', 'trigonometry', 'logarithms'],
      socialImage: {
        path: 'assets/app-icons/calculator.png',
        type: 'image/png',
        width: 350,
        height: 350,
        alt: 'Calculator — Layered blue calculator with a pale display and cyan arithmetic keys.',
      },
    },
  },
  {
    id: 'notebook', label: 'Notebook', icon: 'document',
    group: 'work',
    version: '1.8.0',
    image: 'assets/app-icons/webp/notebook.webp',
    description: 'Organize notes into groups and keep your documents together in one notebook.',
  },
  {
    id: 'todo-list', label: 'Todo List', icon: 'checklist',
    group: 'work',
    version: '1.6.4',
    image: 'assets/app-icons/webp/todo-list.webp',
    description: 'Write, organize, and prioritize tasks in simple lists that archive automatically.',
    metadata: {
      keywords: ['todo list', 'tasks', 'checklist', 'task planning'],
      socialImage: {
        path: 'assets/app-icons/todo-list.png',
        type: 'image/png',
        width: 1254,
        height: 1254,
        alt: 'Todo List — Pale blue checklist with cyan checkboxes and a layered blue folded corner.',
      },
    },
  },
  {
    id: 'solve-it-grid', label: 'Solve-It Grid', icon: 'grid',
    group: 'work',
    version: '1.3.2',
    image: 'assets/app-icons/webp/solve-it-grid.webp',
    description: 'Build four task lists, then follow a lively grid that turns them into one task at a time.',
    metadata: {
      keywords: ['solve-it grid', 'four-section chart', 'behavior reflection'],
      socialImage: {
        path: 'assets/app-icons/solve-it-grid.png',
        type: 'image/png',
        width: 1254,
        height: 1254,
        alt: 'Solve-It Grid — A layered blue four-section chart with a cyan checkmark.',
      },
    },
  },
  {
    id: 'index-cards', label: 'Index Cards', icon: 'cards',
    group: 'study',
    version: '1.28.6',
    image: 'assets/app-icons/webp/index-cards.webp',
    description: 'Create flash cards or fill-in-the-blanks sets, then review or view them at your own pace.',
  },
  {
    id: 'word-search', label: 'Word Search', icon: 'word-search',
    group: 'study',
    version: '1.18.6',
    image: 'assets/app-icons/webp/word-search.webp',
    description: 'Create your own word searches, find every word, and pick up where you left off.'
  },
  {
    id: 'crossword', label: 'Crossword', icon: 'crossword',
    group: 'study',
    version: '1.13.6',
    image: 'assets/app-icons/webp/crossword.webp',
    description: 'Create your own crosswords, solve the clues, and pick up where you left off.',
    metadata: {
      keywords: ['crossword', 'crossword puzzle', 'crossword maker', 'clues'],
      socialImage: {
        path: 'assets/app-icons/crossword.png',
        type: 'image/png',
        width: 350,
        height: 350,
        alt: 'Crossword — An azure blue and icy-white crossword grid.',
      },
    },
  },
  {
    id: 'guide', label: 'Guide', icon: 'document',
    group: 'master',
    version: '2.26.0',
    image: 'assets/app-icons/webp/guide.webp',
    description: 'Teach and explore ideas through interactive map lessons, Teaching Blocks, or simple lists.',
    metadata: {
      keywords: ['guide', 'study notes', 'learning', 'revision'],
      socialImage: {
        path: 'assets/app-icons/guide.png',
        type: 'image/png',
        width: 350,
        height: 350,
        alt: 'Guide — A folded study map with connected waypoints and a destination flag.',
      },
    },
  },
  {
    id: 'knowledge-check', label: 'Review', icon: 'checklist',
    group: 'master',
    version: '1.60.0',
    image: 'assets/app-icons/webp/knowledge-check.webp',
    description: 'Make knowledge sets to study, quiz yourself, or take a test.',
    metadata: {
      keywords: ['review', 'study', 'quiz', 'self assessment', 'learning'],
      socialImage: {
        path: 'assets/app-icons/knowledge-check.png',
        type: 'image/png',
        width: 350,
        height: 350,
        alt: 'Review — A layered blue document with a folded corner and a cyan checkmark badge.',
      },
    },
  },
];

// Derive canonical paths once for both the browser and static page generation.
export const featureDefinitions: readonly FeatureDefinition[] = featureEntries.map((feature): FeatureDefinition => ({
  ...feature,
  path: feature.id === 'knowledge-check' ? '/review/'
    : feature.homeFolder ? `${homeFolderPath(feature.homeFolder)}${feature.id}/` : `/${feature.id}/`,
}));

// Legacy public URLs are independent of stable feature and workspace identifiers.
export const legacyFeatureRoutes: Readonly<Record<string, string>> = {
  '/study-guide/': '/guide/',
  '/knowledge-check/': '/review/',
  '/knowledge-set/': '/review/',
};

export function canonicalFeatureRoute(path: string): string {
  const withSlash = path.endsWith('/') ? path : path + '/';
  return Object.hasOwn(legacyFeatureRoutes, withSlash) ? legacyFeatureRoutes[withSlash] : path;
}
