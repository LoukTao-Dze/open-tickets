import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { SupabaseService } from '../../supabase/supabase.service';
import { KanbanService } from './kanban.service';
import { TicketOptionCategory, TicketOptionDto } from './dto/ticket-option.dto';
import { ColumnDto, LanePriority } from './dto/column.dto';

describe('KanbanService lanes', () => {
  let service: KanbanService;
  const query = {
    insert: jest.fn().mockReturnThis(),
    update: jest.fn().mockReturnThis(),
    delete: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    order: jest.fn().mockReturnThis(),
    single: jest.fn(),
    maybeSingle: jest.fn(),
    returns: jest.fn(),
  };
  const client = { from: jest.fn().mockReturnValue(query) };
  const lane = {
    id: 'custom-lane',
    name: 'Review',
    color: '#123abc',
    priority: LanePriority.TODO,
    status: 'active',
  };
  const payload = { name: lane.name, color: lane.color };

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        KanbanService,
        { provide: SupabaseService, useValue: { getClient: () => client } },
      ],
    }).compile();
    service = module.get<KanbanService>(KanbanService);
  });

  afterEach(() => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
  });

  it('creates a lane with a generated ID and stored color', async () => {
    query.single.mockResolvedValue({ data: lane, error: null });
    await expect(service.createColumn(payload)).resolves.toEqual({
      data: { ...lane, count: 0, tickets: [] },
    });
    expect(query.insert).toHaveBeenCalledWith({
      ...payload,
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
    });
  });

  it('changes the name and color without changing the lane ID', async () => {
    query.maybeSingle.mockResolvedValue({ data: lane, error: null });
    await expect(service.updateColumn(lane.id, payload)).resolves.toMatchObject(
      {
        data: lane,
      },
    );
    expect(query.update).toHaveBeenCalledWith(payload);
    expect(query.eq).toHaveBeenCalledWith('id', lane.id);
  });

  it('saves lane order by updating each lane position', async () => {
    query.select.mockResolvedValueOnce({
      data: [{ id: 'todo' }, { id: 'review' }],
      error: null,
    });
    await expect(service.reorderColumns(['review', 'todo'])).resolves.toEqual({
      data: { columnIds: ['review', 'todo'] },
    });
    expect(query.update).toHaveBeenNthCalledWith(1, { position: 1 });
    expect(query.update).toHaveBeenNthCalledWith(2, { position: 2 });
    expect(query.eq).toHaveBeenNthCalledWith(1, 'id', 'review');
    expect(query.eq).toHaveBeenNthCalledWith(2, 'id', 'todo');
  });

  it.each([['todo'], ['todo', 'review', 'extra'], ['todo', 'missing']])(
    'rejects a stale lane list without changing any position: %s',
    async (...columnIds) => {
      query.select.mockResolvedValueOnce({
        data: [{ id: 'todo' }, { id: 'review' }],
        error: null,
      });
      await expect(service.reorderColumns(columnIds)).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(query.update).not.toHaveBeenCalled();
    },
  );

  it('fails when any lane position cannot be saved', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
    query.select.mockResolvedValueOnce({ data: [{ id: 'todo' }], error: null });
    query.eq.mockResolvedValueOnce({ error: { code: 'DB_ERROR' } });
    await expect(service.reorderColumns(['todo'])).rejects.toBeInstanceOf(
      InternalServerErrorException,
    );
  });

  it('deletes an empty lane', async () => {
    query.maybeSingle.mockResolvedValue({ data: { id: lane.id }, error: null });
    await expect(service.deleteColumn(lane.id)).resolves.toEqual({
      data: { id: lane.id },
    });
  });

  it('rejects deletion when the database finds any card, including a concurrent insert', async () => {
    query.maybeSingle.mockResolvedValue({
      data: null,
      error: { code: '23503' },
    });
    await expect(service.deleteColumn(lane.id)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it.each(['update', 'delete'])(
    'returns not found for a missing lane on %s',
    async (operation) => {
      query.maybeSingle.mockResolvedValue({ data: null, error: null });
      const request =
        operation === 'update'
          ? service.updateColumn(lane.id, payload)
          : service.deleteColumn(lane.id);
      await expect(request).rejects.toBeInstanceOf(NotFoundException);
    },
  );

  it.each(['create', 'update', 'delete'])(
    'surfaces database errors on %s without exposing details',
    async (operation) => {
      jest.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
      const failure = {
        data: null,
        error: { code: 'DB_ERROR', message: 'private details' },
      };
      query.single.mockResolvedValue(failure);
      query.maybeSingle.mockResolvedValue(failure);
      const request =
        operation === 'create'
          ? service.createColumn(payload)
          : operation === 'update'
            ? service.updateColumn(lane.id, payload)
            : service.deleteColumn(lane.id);
      await expect(request).rejects.toBeInstanceOf(
        InternalServerErrorException,
      );
      expect(Logger.prototype.error).toHaveBeenCalledWith(
        expect.not.stringContaining('private details'),
      );
    },
  );

  it('loads persisted colors and uses database lane order rather than fixed IDs', async () => {
    query.returns.mockResolvedValue({ data: [lane], error: null });
    client.from.mockReturnValueOnce(query).mockReturnValueOnce({
      select: jest.fn().mockResolvedValue({ data: [], error: null }),
    });
    await expect(service.getBoard()).resolves.toEqual({
      data: [{ ...lane, count: 0, tickets: [] }],
    });
    expect(query.order).toHaveBeenCalledWith('position', { ascending: true });
    expect(query.select).toHaveBeenCalledWith(
      expect.stringContaining('priority'),
    );
  });

  it('stores lane priority and preserves it when omitted', async () => {
    query.single.mockResolvedValue({
      data: { ...lane, priority: LanePriority.COMPLETE },
      error: null,
    });
    await expect(
      service.createColumn({ ...payload, priority: LanePriority.COMPLETE }),
    ).resolves.toMatchObject({ data: { priority: LanePriority.COMPLETE } });
    expect(query.insert).toHaveBeenCalledWith(
      expect.objectContaining({ priority: LanePriority.COMPLETE }),
    );
    query.maybeSingle.mockResolvedValue({
      data: { ...lane, priority: LanePriority.COMPLETE },
      error: null,
    });
    await service.updateColumn(lane.id, payload);
    expect(query.update).toHaveBeenLastCalledWith(payload);
    await service.updateColumn(lane.id, { ...payload, priority: LanePriority.FAIL });
    expect(query.update).toHaveBeenLastCalledWith({
      ...payload,
      priority: LanePriority.FAIL,
    });
  });

  it('rejects invalid lane priority values', async () => {
    for (const priority of [null, 'invalid', 0, true]) {
      const dto = plainToInstance(ColumnDto, { ...payload, priority });
      expect(
        (await validate(dto)).some((error) => error.property === 'priority'),
      ).toBe(true);
    }
    expect(await validate(plainToInstance(ColumnDto, payload))).toHaveLength(0);
    for (const priority of Object.values(LanePriority)) {
      expect(await validate(plainToInstance(ColumnDto, { ...payload, priority }))).toHaveLength(0);
    }
  });

  it('loads ticket options from the database in the stored order', async () => {
    query.returns.mockResolvedValue({
      data: [
        { category: 'priority', label: 'High', icon: null },
        { category: 'task_type', label: 'Bug', icon: null },
        { category: 'job_type', label: 'Backend', icon: null },
        { category: 'meta', label: 'Ready', icon: 'bolt' },
      ],
      error: null,
    });
    await expect(service.getTicketOptions()).resolves.toEqual({
      data: {
        priorities: ['High'],
        taskTypes: ['Bug'],
        jobTypes: ['Backend'],
        meta: [{ icon: 'bolt', label: 'Ready' }],
      },
    });
    expect(client.from).toHaveBeenCalledWith('kanban_ticket_options');
    expect(query.order).toHaveBeenCalledWith('position', { ascending: true });
  });

  it('surfaces option database errors without exposing details', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
    query.returns.mockResolvedValue({
      data: null,
      error: { code: 'DB_ERROR', message: 'private details' },
    });
    await expect(service.getTicketOptions()).rejects.toBeInstanceOf(
      InternalServerErrorException,
    );
    expect(Logger.prototype.error).toHaveBeenCalledWith(
      expect.not.stringContaining('private details'),
    );
  });

  it('creates a custom priority and updates an option without changing tickets', async () => {
    const option = {
      id: 'id',
      category: TicketOptionCategory.PRIORITY,
      label: 'Critical',
      icon: null,
    };
    query.single.mockResolvedValue({ data: option, error: null });
    await expect(service.createTicketOption(option)).resolves.toEqual({
      data: option,
    });
    expect(query.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        label: 'Critical',
        category: TicketOptionCategory.PRIORITY,
      }),
    );
    query.maybeSingle.mockResolvedValue({ data: option, error: null });
    await expect(service.updateTicketOption('id', option)).resolves.toEqual({
      data: option,
    });
    expect(query.update).toHaveBeenCalledWith({
      label: 'Critical',
      icon: null,
    });
    expect(client.from).not.toHaveBeenCalledWith('kanban_tickets');
  });

  it('deletes only the option and reports missing records', async () => {
    query.maybeSingle
      .mockResolvedValueOnce({ data: { id: 'id' }, error: null })
      .mockResolvedValueOnce({ data: null, error: null });
    await expect(service.deleteTicketOption('id')).resolves.toEqual({
      data: { id: 'id' },
    });
    await expect(service.deleteTicketOption('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(client.from).not.toHaveBeenCalledWith('kanban_tickets');
  });

  it('rejects invalid meta icon combinations and duplicate names', async () => {
    await expect(
      service.createTicketOption({
        category: TicketOptionCategory.META,
        label: 'Ready',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createTicketOption({
        category: TicketOptionCategory.JOB_TYPE,
        label: 'QA',
        icon: 'bolt',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    query.single.mockResolvedValue({ data: null, error: { code: '23505' } });
    await expect(
      service.createTicketOption({
        category: TicketOptionCategory.PRIORITY,
        label: 'High',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('validates option input at the API boundary', async () => {
    const valid = plainToInstance(TicketOptionDto, {
      category: 'meta', label: '  Ready  ', icon: 'task_alt',
    });
    expect(await validate(valid)).toHaveLength(0);
    expect(valid.label).toBe('Ready');
    const invalid = plainToInstance(TicketOptionDto, {
      category: 'other', label: '   ', icon: '<svg>',
    });
    expect((await validate(invalid)).map((error) => error.property)).toEqual(
      expect.arrayContaining(['category', 'label', 'icon']),
    );
  });
});
