import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { mkdtempSync, rmSync } from 'node:fs';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { Activity } from '../activity/activity.entity';
import { DayOff } from '../day-off/day-off.entity';
import { JiraSyncRun } from '../jira/jira-sync-run.entity';
import { JiraWorklog } from '../jira/jira-worklog.entity';
import { Ticket } from '../ticket/ticket.entity';
import { TicketModule } from '../ticket/ticket.module';
import { useLocalRequestGuard } from './local-request';

const port = Number(process.env.PORT ?? 47821);
const host = `127.0.0.1:${port}`;

describe('local request guard on the REST API', () => {
  let dir: string;
  let app: INestApplication;

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'local-request-'));
    const moduleRef = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'sqlite',
          database: join(dir, 'test.db'),
          entities: [Ticket, Activity, JiraSyncRun, JiraWorklog, DayOff],
          synchronize: true,
        }),
        TicketModule,
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    useLocalRequestGuard(app); // the same wiring as src/main.ts
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  });

  const http = () => request(app.getHttpServer() as Server);

  const newTicket = {
    title: 'Guarded',
    type: 'operation',
    status: 'todo',
  };

  it('refuses a DNS-rebinding Host (a name that resolves to 127.0.0.1)', async () => {
    const res = await http()
      .get('/tickets')
      .set('Host', `attacker.example:${port}`);
    expect(res.status).toBe(403);
    expect((res.body as { message: string }).message).toBe(
      'Host header not allowed',
    );
  });

  it('refuses a request with no Host header', async () => {
    const res = await http().get('/tickets').unset('Host');
    expect(res.status).toBe(403);
  });

  it('refuses a cross-origin write, and stores nothing', async () => {
    const res = await http()
      .post('/tickets')
      .set('Host', host)
      .set('Origin', 'http://evil.example')
      .set('Content-Type', 'application/json')
      .send(newTicket);
    expect(res.status).toBe(403);
    expect((res.body as { message: string }).message).toBe(
      'Browser requests are not allowed',
    );

    const list = await http().get('/tickets').set('Host', host);
    expect(list.status).toBe(200);
    expect(list.body).toEqual([]);
  });

  it('refuses a cross-origin read even from a loopback Host', async () => {
    const res = await http()
      .get('/tickets')
      .set('Host', host)
      .set('Origin', 'null');
    expect(res.status).toBe(403);
  });

  it('serves local clients on 127.0.0.1 and localhost without an Origin', async () => {
    const ip = await http().get('/tickets').set('Host', host);
    expect(ip.status).toBe(200);
    const name = await http().get('/tickets').set('Host', `localhost:${port}`);
    expect(name.status).toBe(200);

    const created = await http()
      .post('/tickets')
      .set('Host', host)
      .set('Content-Type', 'application/json')
      .send(newTicket);
    expect(created.status).toBe(201);
  });
});
