import { MongoClient, type Collection, type Db } from 'mongodb';
import { type Approval, type Department, type Project, type WorkItem, type WorkStore } from './work.service';

/** Mongo documents use stable string `_id`s matching the contract. */
type AppDoc = { _id: string; [key: string]: unknown };

/** Tags records written by this API implementation. */
const SOURCE = 'typescript-nestjs';

function toModel<T>(doc: AppDoc | null): T | undefined {
  if (!doc) return undefined;
  const { _id, ...rest } = doc;
  return { id: String(_id), ...rest } as unknown as T;
}

/** MongoDB-backed store. */
export class MongoWorkService implements WorkStore {
  private constructor(
    private readonly client: MongoClient,
    private readonly db: Db,
  ) {}

  static async connect(uri: string, dbName: string): Promise<MongoWorkService> {
    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
    await client.connect();
    return new MongoWorkService(client, client.db(dbName));
  }

  private coll(name: string): Collection<AppDoc> {
    return this.db.collection<AppDoc>(name);
  }

  private newId(prefix: string): string {
    return `${prefix}-${Date.now()}${Math.floor(Math.random() * 10000)}`;
  }
  private now(): string {
    return new Date().toISOString();
  }

  async listDepartments(): Promise<Department[]> {
    const docs = await this.coll('departments').find().sort({ _id: 1 }).toArray();
    return docs.map((d) => toModel<Department>(d)!);
  }
  async getDepartment(id: string): Promise<Department | undefined> {
    return toModel<Department>(await this.coll('departments').findOne({ _id: id }));
  }
  async listProjects(): Promise<Project[]> {
    const docs = await this.coll('projects').find().sort({ _id: 1 }).toArray();
    return docs.map((d) => toModel<Project>(d)!);
  }
  async getProject(id: string): Promise<Project | undefined> {
    return toModel<Project>(await this.coll('projects').findOne({ _id: id }));
  }
  async createProject(input: { name: string; department_id: string }): Promise<Project> {
    const doc: AppDoc = { _id: this.newId('proj'), name: input.name, department_id: input.department_id, created_at: this.now(), source: SOURCE };
    await this.coll('projects').insertOne(doc);
    return toModel<Project>(doc)!;
  }
  async listWorkItems(projectId?: string): Promise<WorkItem[]> {
    const q = projectId ? { project_id: projectId } : {};
    const docs = await this.coll('work_items').find(q).sort({ _id: 1 }).toArray();
    return docs.map((d) => toModel<WorkItem>(d)!);
  }
  async getWorkItem(id: string): Promise<WorkItem | undefined> {
    return toModel<WorkItem>(await this.coll('work_items').findOne({ _id: id }));
  }
  async createWorkItem(input: { project_id: string; title: string; description?: string }): Promise<WorkItem> {
    const doc: AppDoc = { _id: this.newId('wi'), project_id: input.project_id, title: input.title, status: 'open', created_at: this.now(), source: SOURCE };
    if (input.description) doc.description = input.description;
    await this.coll('work_items').insertOne(doc);
    return toModel<WorkItem>(doc)!;
  }
  async assignWorkItem(id: string, assignee: string): Promise<WorkItem | undefined> {
    const res = await this.coll('work_items').updateOne({ _id: id }, { $set: { assignee } });
    if (res.matchedCount === 0) return undefined;
    return this.getWorkItem(id);
  }
  async listApprovals(): Promise<Approval[]> {
    const docs = await this.coll('approvals').find().sort({ _id: 1 }).toArray();
    return docs.map((d) => toModel<Approval>(d)!);
  }
  async createApproval(workItemId: string, requestedBy: string): Promise<Approval> {
    const doc: AppDoc = { _id: this.newId('ap'), work_item_id: workItemId, requested_by: requestedBy, status: 'pending', source: SOURCE };
    await this.coll('approvals').insertOne(doc);
    return toModel<Approval>(doc)!;
  }
  async decideApproval(id: string, status: 'approved' | 'rejected'): Promise<Approval | undefined> {
    const res = await this.coll('approvals').updateOne({ _id: id }, { $set: { status, decided_at: this.now() } });
    if (res.matchedCount === 0) return undefined;
    return toModel<Approval>(await this.coll('approvals').findOne({ _id: id }));
  }
}
