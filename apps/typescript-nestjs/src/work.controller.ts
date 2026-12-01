import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpException,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { Request as ExpressRequest } from 'express';
import {
  WORK_STORE,
  type Approval,
  type Department,
  type Project,
  type WorkItem,
  type WorkStore,
} from './work.service';

/** Canonical error envelope shared across frameworks. */
function error(code: string, message: string, status: number): never {
  throw new HttpException({ error: { code, message } }, status);
}

function forbidden(message: string): never {
  throw new ForbiddenException({
    error: { code: 'forbidden', message },
  });
}

function headerString(v: string | string[] | undefined): string {
  return Array.isArray(v) ? (v[0] ?? '') : (v ?? '');
}

/** Map an HTTP request to the canonical MCP tool name (contracts/tools.json). */
function toolForRequest(method: string, path: string): string {
  const segs = path.split('/').filter((s) => s !== '');
  const n = segs.length;
  if (method === 'GET') {
    if (n === 1) {
      if (segs[0] === 'departments') return 'list_departments';
      if (segs[0] === 'projects') return 'list_projects';
      if (segs[0] === 'work-items') return 'list_work_items';
      if (segs[0] === 'approvals') return 'list_approvals';
    }
    if (n === 2) {
      if (segs[0] === 'departments') return 'get_department';
      if (segs[0] === 'projects') return 'get_project';
      if (segs[0] === 'work-items') return 'get_work_item';
    }
  } else if (method === 'POST') {
    if (n === 1) {
      if (segs[0] === 'projects') return 'create_project';
      if (segs[0] === 'work-items') return 'create_work_item';
      if (segs[0] === 'approvals') return 'submit_for_approval';
    }
    if (n === 3 && segs[0] === 'approvals') {
      if (segs[2] === 'approve') return 'approve_request';
      if (segs[2] === 'reject') return 'reject_request';
    }
  } else if (method === 'PATCH') {
    if (n === 3 && segs[0] === 'work-items' && segs[2] === 'assignee') return 'assign_work_item';
  }
  return '';
}

/**
 * Fail-closed authorization. AUTHZ_MODE=open bypasses authorization for local
 * development; AUTHZ_MODE=enforce asks Pirahna AI Access (POST /authorize) for
 * a real allow/deny decision; anything else denies. Returns the principal.
 */
async function authorize(req: ExpressRequest): Promise<string> {
  const principal = headerString(req.headers['x-principal']);
  if (process.env.AUTHZ_MODE === 'open') {
    return principal;
  }
  if (process.env.AUTHZ_MODE === 'enforce') {
    const base = (process.env.AUTHZ_URL ?? '').replace(/\/+$/, '');
    if (!base) forbidden('authorization service not configured');
    const tool = toolForRequest(req.method.toUpperCase(), req.originalUrl.split('?')[0]);
    if (!tool) forbidden('no authorization mapping for this request');
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    const auth = headerString(req.headers['authorization']);
    if (auth) headers['authorization'] = auth;
    try {
      const resp = await fetch(`${base}/authorize`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ tool, principalId: principal }),
        signal: AbortSignal.timeout(5000),
      });
      if (!resp.ok) forbidden('authorization service error (fail-closed)');
      const decision = (await resp.json()) as { allow?: boolean; reason?: string };
      if (!decision.allow) forbidden(decision.reason || 'denied by policy');
      return principal;
    } catch (err) {
      if (err instanceof ForbiddenException) throw err;
      forbidden('authorization service unavailable (fail-closed)');
    }
  }
  forbidden('authorization not configured (fail-closed)');
}

@Controller()
export class WorkController {
  constructor(@Inject(WORK_STORE) private readonly service: WorkStore) {}

  @Get('/departments')
  async listDepartments(@Req() req: ExpressRequest): Promise<Department[]> {
    await authorize(req);
    return this.service.listDepartments();
  }

  @Get('/departments/:id')
  async getDepartment(@Req() req: ExpressRequest, @Param('id') id: string): Promise<Department> {
    await authorize(req);
    const d = await this.service.getDepartment(id);
    if (!d) error('not_found', 'department not found', 404);
    return d;
  }

  @Get('/projects')
  async listProjects(@Req() req: ExpressRequest): Promise<Project[]> {
    await authorize(req);
    return this.service.listProjects();
  }

  @Get('/projects/:id')
  async getProject(@Req() req: ExpressRequest, @Param('id') id: string): Promise<Project> {
    await authorize(req);
    const p = await this.service.getProject(id);
    if (!p) error('not_found', 'project not found', 404);
    return p;
  }

  @Post('/projects')
  async createProject(
    @Req() req: ExpressRequest,
    @Body() body: { name?: string; department_id?: string },
  ): Promise<Project> {
    await authorize(req);
    if (!body?.name || !body?.department_id) error('validation_error', 'name and department_id are required', 400);
    return this.service.createProject({ name: body.name, department_id: body.department_id });
  }

  @Get('/work-items')
  async listWorkItems(
    @Req() req: ExpressRequest,
    @Query('project_id') projectId?: string,
  ): Promise<WorkItem[]> {
    await authorize(req);
    return this.service.listWorkItems(projectId);
  }

  @Get('/work-items/:id')
  async getWorkItem(@Req() req: ExpressRequest, @Param('id') id: string): Promise<WorkItem> {
    await authorize(req);
    const w = await this.service.getWorkItem(id);
    if (!w) error('not_found', 'work item not found', 404);
    return w;
  }

  @Post('/work-items')
  async createWorkItem(
    @Req() req: ExpressRequest,
    @Body() body: { project_id?: string; title?: string; description?: string },
  ): Promise<WorkItem> {
    await authorize(req);
    if (!body?.project_id || !body?.title) error('validation_error', 'project_id and title are required', 400);
    return this.service.createWorkItem({ project_id: body.project_id, title: body.title, description: body.description });
  }

  @Patch('/work-items/:id/assignee')
  async assignWorkItem(
    @Req() req: ExpressRequest,
    @Param('id') id: string,
    @Body() body: { assignee?: string },
  ): Promise<WorkItem> {
    await authorize(req);
    if (!body?.assignee) error('validation_error', 'assignee is required', 400);
    const w = await this.service.assignWorkItem(id, body.assignee);
    if (!w) error('not_found', 'work item not found', 404);
    return w;
  }

  @Get('/approvals')
  async listApprovals(@Req() req: ExpressRequest): Promise<Approval[]> {
    await authorize(req);
    return this.service.listApprovals();
  }

  @Post('/approvals')
  async createApproval(
    @Req() req: ExpressRequest,
    @Body() body: { work_item_id?: string },
  ): Promise<Approval> {
    const principal = await authorize(req);
    if (!body?.work_item_id) error('validation_error', 'work_item_id is required', 400);
    return this.service.createApproval(body.work_item_id, principal);
  }

  @Post('/approvals/:id/approve')
  @HttpCode(200)
  async approve(@Req() req: ExpressRequest, @Param('id') id: string): Promise<Approval> {
    await authorize(req);
    const a = await this.service.decideApproval(id, 'approved');
    if (!a) error('not_found', 'approval not found', 404);
    return a;
  }

  @Post('/approvals/:id/reject')
  @HttpCode(200)
  async reject(@Req() req: ExpressRequest, @Param('id') id: string): Promise<Approval> {
    await authorize(req);
    const a = await this.service.decideApproval(id, 'rejected');
    if (!a) error('not_found', 'approval not found', 404);
    return a;
  }
}
