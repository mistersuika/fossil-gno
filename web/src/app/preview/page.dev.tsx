import { config } from '@/lib/config';
import { notFound } from 'next/navigation';
import { DesignLab } from '@/demo/DesignLab';
import './preview.css';

export const dynamic = 'force-dynamic';

export default function PreviewPage() {
  if (process.env.NODE_ENV !== 'development' || config.profile !== 'preview') notFound();
  return <DesignLab />;
}
