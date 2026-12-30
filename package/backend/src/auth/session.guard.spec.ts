import { INestApplication, UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';
import { CanvasController } from '../modules/canvas/canvas.controller';
import { CanvasService } from '../modules/canvas/canvas.service';
import { KanbanController } from '../modules/kanban/kanban.controller';
import { KanbanService } from '../modules/kanban/kanban.service';
import { ProjectsController } from '../modules/projects/projects.controller';
import { ProjectsService } from '../modules/projects/projects.service';
import { ProjectAccessService } from '../modules/roles/project-access.service';
import { SESSION_COOKIE } from './auth.constants';
import { AuthService } from './auth.service';
import { SessionGuard } from './session.guard';
import { SessionStore } from './session-store';

describe('SessionGuard on mutation routes', () => {
  let app: INestApplication<Server>;
  const validSessionId = 'valid-session';
  const auth = {
    getSession: jest.fn((sessionId: string | undefined) => {
      if (sessionId !== validSessionId) {
        throw new UnauthorizedException();
      }
      return Promise.resolve({ user: { role: 'user' } });
    }),
  };
  const mutation = jest.fn().mockReturnValue({ ok: true });
  const id = 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11';
  const routes = [
    { method: 'post', path: '/api/projects/projects', status: 201 },
    { method: 'put', path: `/api/projects/update/${id}`, status: 200 },
    { method: 'patch', path: `/api/projects/${id}/archive`, status: 200 },
    { method: 'delete', path: `/api/projects/delete/${id}`, status: 200 },
    { method: 'post', path: '/api/canvas/save-canvas-item', status: 201 },
    { method: 'post', path: '/api/canvas/delete-canvas-item', status: 201 },
    { method: 'post', path: '/api/kanban/tickets', status: 201 },
    { method: 'put', path: `/api/kanban/tickets/${id}`, status: 200 },
    { method: 'patch', path: `/api/kanban/tickets/${id}/column`, status: 200 },
    { method: 'delete', path: `/api/kanban/tickets/${id}`, status: 200 },
  ] as const;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ProjectsController, CanvasController, KanbanController],
      providers: [
        SessionGuard,
        { provide: AuthService, useValue: auth },
        {
          provide: ProjectAccessService,
          useValue: {
            assertProjectAccess: jest.fn().mockResolvedValue('edit'),
          },
        },
        { provide: SessionStore, useValue: {} },
        {
          provide: ProjectsService,
          useValue: {
            createProject: mutation,
            updateProject: mutation,
            deleteProject: mutation,
          },
        },
        {
          provide: CanvasService,
          useValue: { saveCanvasItem: mutation, deleteCanvasItem: mutation },
        },
        {
          provide: KanbanService,
          useValue: {
            createTicket: mutation,
            updateTicket: mutation,
            moveTicket: mutation,
            deleteTicket: mutation,
          },
        },
      ],
    }).compile();
    app = module.createNestApplication<INestApplication<Server>>();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterEach(() => jest.clearAllMocks());
  afterAll(async () => app.close());

  it.each(routes)(
    'requires a valid session for $method $path',
    async ({ method, path, status }) => {
      const server = app.getHttpServer();
      await request(server)[method](path).send({}).expect(401);
      await request(server)
        [method](path)
        .set('Cookie', `${SESSION_COOKIE}=invalid`)
        .send({})
        .expect(401);
      expect(mutation).not.toHaveBeenCalled();

      await request(server)
        [method](path)
        .set('Cookie', `${SESSION_COOKIE}=${validSessionId}`)
        .send(path.endsWith('/archive') ? { is_archive: true } : {})
        .expect(status)
        .expect({ ok: true });
      expect(mutation).toHaveBeenCalledTimes(1);
    },
  );
});
