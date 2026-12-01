import { Injectable } from '@nestjs/common';

/** Provider token for the selected persistence store. */
export const WORK_STORE = 'WORK_STORE';

export interface Department {
  id: string;
  name: string;
}
export interface Project {
  id: string;
  name: string;
  department_id: string;
  created_at: string;
}
export interface WorkItem {
  id: string;
  project_id: string;
  title: string;
  description?: string;
  assignee?: string;
  status: string;
  created_at: string;
}
export interface Approval {
  id: string;
  work_item_id: string;
  requested_by?: string;
  status: string;
  decided_at?: string;
}

/** Persistence contract shared by the in-memory and MongoDB stores. */
export interface WorkStore {
  listDepartments(): Promise<Department[]>;
  getDepartment(id: string): Promise<Department | undefined>;
  listProjects(): Promise<Project[]>;
  getProject(id: string): Promise<Project | undefined>;
  createProject(input: { name: string; department_id: string }): Promise<Project>;
  listWorkItems(projectId?: string): Promise<WorkItem[]>;
  getWorkItem(id: string): Promise<WorkItem | undefined>;
  createWorkItem(input: { project_id: string; title: string; description?: string }): Promise<WorkItem>;
  assignWorkItem(id: string, assignee: string): Promise<WorkItem | undefined>;
  listApprovals(): Promise<Approval[]>;
  createApproval(workItemId: string, requestedBy: string): Promise<Approval>;
  decideApproval(id: string, status: 'approved' | 'rejected'): Promise<Approval | undefined>;
}

/** Canonical seed data (mirrors mongodb/seed/seed.json). */
export const SEED = {
  departments: [
    { _id: 'dep-eng', name: 'Engineering' },
    { _id: 'dep-ops', name: 'Operations' },
  ],
  projects: [
    { _id: 'proj-1', name: 'Security Review', department_id: 'dep-eng', created_at: '2026-01-05T09:00:00Z' },
    { _id: 'proj-2', name: 'Data Platform', department_id: 'dep-eng', created_at: '2026-01-12T09:00:00Z' },
  ],
  work_items: [
    { _id: 'wi-1', project_id: 'proj-1', title: 'Review access controls', status: 'open', created_at: '2026-01-06T09:00:00Z' },
    { _id: 'wi-2', project_id: 'proj-1', title: 'Add MCP endpoint', assignee: 'ana', status: 'in-progress', created_at: '2026-01-06T10:00:00Z' },
    { _id: 'wi-3', project_id: 'proj-2', title: 'Backfill snapshots', status: 'open', created_at: '2026-01-13T09:00:00Z' },
  ],
  approvals: [{ _id: 'ap-1', work_item_id: 'wi-2', requested_by: 'ana', status: 'pending' }],
};

@Injectable()
export class MemoryWorkService implements WorkStore {
  private seq = 1000;
  private readonly departments: Record<string, Department> = Object.fromEntries(
    SEED.departments.map((d) => [d._id, { id: d._id, name: d.name }]),
  );
  private readonly projects: Record<string, Project> = Object.fromEntries(
    SEED.projects.map((p) => [p._id, { id: p._id, name: p.name, department_id: p.department_id, created_at: p.created_at }]),
  );
  private readonly workItems: Record<string, WorkItem> = Object.fromEntries(
    SEED.work_items.map((w) => [
      w._id,
      { id: w._id, project_id: w.project_id, title: w.title, assignee: w.assignee, status: w.status, created_at: w.created_at },
    ]),
  );
  private readonly approvals: Record<string, Approval> = Object.fromEntries(
    SEED.approvals.map((a) => [a._id, { id: a._id, work_item_id: a.work_item_id, requested_by: a.requested_by, status: a.status }]),
  );

  private nextId(prefix: string): string {
    this.seq += 1;
    return `${prefix}-${this.seq}`;
  }
  private now(): string {
    return new Date().toISOString();
  }

  async listDepartments(): Promise<Department[]> {
    return Object.values(this.departments);
  }
  async getDepartment(id: string): Promise<Department | undefined> {
    return this.departments[id];
  }
  async listProjects(): Promise<Project[]> {
    return Object.values(this.projects);
  }
  async getProject(id: string): Promise<Project | undefined> {
    return this.projects[id];
  }
  async createProject(input: { name: string; department_id: string }): Promise<Project> {
    const p: Project = { id: this.nextId('proj'), name: input.name, department_id: input.department_id, created_at: this.now() };
    this.projects[p.id] = p;
    return p;
  }
  async listWorkItems(projectId?: string): Promise<WorkItem[]> {
    let items = Object.values(this.workItems);
    if (projectId) items = items.filter((w) => w.project_id === projectId);
    return items;
  }
  async getWorkItem(id: string): Promise<WorkItem | undefined> {
    return this.workItems[id];
  }
  async createWorkItem(input: { project_id: string; title: string; description?: string }): Promise<WorkItem> {
    const w: WorkItem = {
      id: this.nextId('wi'),
      project_id: input.project_id,
      title: input.title,
      description: input.description,
      status: 'open',
      created_at: this.now(),
    };
    this.workItems[w.id] = w;
    return w;
  }
  async assignWorkItem(id: string, assignee: string): Promise<WorkItem | undefined> {
    const w = this.workItems[id];
    if (!w) return undefined;
    w.assignee = assignee;
    return w;
  }
  async listApprovals(): Promise<Approval[]> {
    return Object.values(this.approvals);
  }
  async createApproval(workItemId: string, requestedBy: string): Promise<Approval> {
    const a: Approval = { id: this.nextId('ap'), work_item_id: workItemId, requested_by: requestedBy, status: 'pending' };
    this.approvals[a.id] = a;
    return a;
  }
  async decideApproval(id: string, status: 'approved' | 'rejected'): Promise<Approval | undefined> {
    const a = this.approvals[id];
    if (!a) return undefined;
    a.status = status;
    a.decided_at = this.now();
    return a;
  }
}
