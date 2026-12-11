import { Controller, Get } from '@nestjs/common';

/** Name the desktop app checks to tell this API from another server on the same port. */
export const APP_NAME = 'my-progress-tracker';

@Controller()
export class AppController {
  @Get('health')
  health() {
    return { app: APP_NAME, ok: true };
  }
}
