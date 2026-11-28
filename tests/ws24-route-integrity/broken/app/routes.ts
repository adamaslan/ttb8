import { index, route } from 'framework';
export default [index('routes/home.tsx'), route('same', './routes/missing.tsx'), route('same', './routes/other.tsx')];
