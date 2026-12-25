import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JiraService } from '../jira/jira.service';
import { TicketController } from './ticket.controller';
import { Ticket, TicketSource, TicketType } from './ticket.entity';
import { TicketService } from './ticket.service';

const ADF = { type: 'doc', content: [] };

describe('PATCH /tickets/:id', () => {
  const jira = { changeStatus: jest.fn() };
  let controller: TicketController;
  let tickets: TicketService;
  let close: () => Promise<void>;

  beforeEach(async () => {
    jira.changeStatus.mockReset().mockResolvedValue(undefined);
    const moduleRef = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'sqlite',
          database: ':memory:',
          entities: [Ticket],
          synchronize: true,
        }),
        TypeOrmModule.forFeature([Ticket]),
      ],
      controllers: [TicketController],
      providers: [TicketService, { provide: JiraService, useValue: jira }],
    }).compile();
    controller = moduleRef.get(TicketController);
    tickets = moduleRef.get(TicketService);
    close = () => moduleRef.close();
  });
  afterEach(() => close());

  const add = (source: TicketSource) =>
    tickets.create({
      title: 'A',
      type: TicketType.SPRINT,
      status: 'todo',
      ticket_no: 'PROJ-1',
      description: 'Hello',
      description_adf: ADF,
      source,
    } as never);

  it('changes a Jira ticket in Jira, then here', async () => {
    const { id } = await add(TicketSource.JIRA);
    await controller.update(id, { status: 'done' });
    expect(jira.changeStatus).toHaveBeenCalledWith('PROJ-1', 'done');
    expect((await tickets.findOne(id))?.status).toBe('done');
  });

  it('changes nothing here when Jira refuses', async () => {
    const { id } = await add(TicketSource.JIRA);
    jira.changeStatus.mockRejectedValue(new Error('not allowed'));
    await expect(
      controller.update(id, { status: 'done', title: 'B' }),
    ).rejects.toThrow('not allowed');
    expect(await tickets.findOne(id)).toMatchObject({
      status: 'todo',
      title: 'A',
    });
  });

  it('leaves Jira alone for manual tickets and unchanged statuses', async () => {
    const manual = await add(TicketSource.MANUAL);
    await controller.update(manual.id, { status: 'done' });
    const fromJira = await add(TicketSource.JIRA);
    await controller.update(fromJira.id, { status: 'todo', title: 'B' });
    expect(jira.changeStatus).not.toHaveBeenCalled();
  });

  it('drops the formatted description only when the text really changes', async () => {
    const { id } = await add(TicketSource.JIRA);
    await controller.update(id, { description: 'Hello' });
    expect((await tickets.findOne(id))?.description_adf).toEqual(ADF);
    await controller.update(id, { description: 'New text' });
    expect((await tickets.findOne(id))?.description_adf).toBeNull();
  });
});
