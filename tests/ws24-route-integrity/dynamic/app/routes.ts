import { index, route } from 'framework';
export default [index('routes/home.tsx'), route('listen/:id', './routes/listen.tsx'), route('files/*', './routes/files.tsx')];
