import { AppController, APP_NAME } from './app.controller';

describe('AppController', () => {
  it('identifies the API on /health', () => {
    expect(new AppController().health()).toEqual({ app: APP_NAME, ok: true });
  });
});
