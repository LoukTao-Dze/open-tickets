import type { KanbanProject } from './kanban.interface';

export type ProjectFilter = 'all' | 'active' | 'review' | 'planning';

export interface ProjectMenuItem extends Omit<KanbanProject, 'description'> {
  description: string;
  owner: string;
  initials: string;
  status: Exclude<ProjectFilter, 'all'>;
  deadline: string;
  icon: string;
  tone: 'secondary' | 'tertiary' | 'primary' | 'neutral';
}
