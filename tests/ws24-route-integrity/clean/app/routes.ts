import { index, route } from 'framework';
export default [index('routes/home.tsx'), route('about', './routes/about.tsx'), route('posts/:id', './routes/post.tsx')];
