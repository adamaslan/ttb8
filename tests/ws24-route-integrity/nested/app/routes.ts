import { index, route } from '@react-router/dev/routes';
export default [index('./routes/home.tsx'), route('parent', './routes/parent.tsx', [route('child', './routes/child.tsx')])];
