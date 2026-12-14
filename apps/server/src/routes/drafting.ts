import type { FastifyInstance } from 'fastify';
import { DRAFTING_MODULE } from '../modules/drafting/index.js';

/**
 * 模块 7：部分法律文书起草（律师函、延期审理/财产保全等申请书）路由注册入口。
 * 边界契约见 docs/architecture/modules.md：强制读取模块 6 事实底座与模块 5 律师名册。
 */
export function registerDraftingRoutes(_app: FastifyInstance): void {
  void DRAFTING_MODULE;
}
