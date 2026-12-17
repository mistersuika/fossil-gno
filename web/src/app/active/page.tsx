import { RecordIndexPage } from '@/components/RecordIndexPage';
import { VisitorGate } from '@/components/VisitorGate';
export default function Page() { return <VisitorGate><RecordIndexPage mode="active"/></VisitorGate>; }
