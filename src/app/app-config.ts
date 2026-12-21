import type { SocialImage } from '../core/metadata.ts';

const socialImage: Readonly<SocialImage> = Object.freeze({
  path: 'assets/dynamic-learner-social-v5.jpg',
  type: 'image/jpeg',
  width: 1200,
  height: 630,
  alt: 'Dynamic Learner — A collection of study tools, with a blue book-and-leaf mark and softly shaded app icons.',
});

export const appConfig = Object.freeze({
  name: 'Dynamic Learner',
  version: '1.7.0',
  description: 'A browser-native collection of focused learning tools for studying, organizing material, and reviewing at your own pace.',
  repositoryUrl: 'https://github.com/FireController1847/ai-dynamic-learner',
  sponsorsUrl: 'https://github.com/sponsors/FireController1847',
  landing: Object.freeze({
    path: '/landing/',
    title: 'Dynamic Learner — Free Study Tools for Students',
    description: 'Completely free. Designed by students. Designed for students. Take notes, make flashcards, build quizzes and study for exams. No account required.',
    keywords: Object.freeze(['free study tools', 'student study tools', 'free flashcards', 'online notebook', 'practice quizzes', 'exam preparation']),
  }),
  license: 'Apache-2.0',
  metadata: Object.freeze({
    language: 'en',
    locale: 'en_US',
    applicationCategory: 'EducationalApplication',
    themeColor: '#0f6cbd',
    backgroundColor: '#ffffff',
    twitterCard: 'summary_large_image',
    keywords: Object.freeze([
      'learning tools',
      'study tools',
      'learning workspace',
      'browser-based learning',
      'index cards',
      'flashcards',
      'notebook',
      'notes',
      'word search',
      'knowledge review',
    ]),
    socialImage,
  }),
});
