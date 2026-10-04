import { setupDomEvents } from "./dom-events.js";
import { setupReferences } from "./references.js";
import { setupEventLoop } from "./event-loop.js";

// module 脚本默认延后执行；HTML 中的实验控件此时已经解析。
setupDomEvents();
setupReferences();
setupEventLoop();
