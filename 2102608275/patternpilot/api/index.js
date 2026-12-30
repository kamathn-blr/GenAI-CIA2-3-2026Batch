// server/createApiApp.ts
import crypto from "crypto";
import dotenv from "dotenv";
import express from "express";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";

// shared/patterns.ts
var ALLOWED_LANGUAGES = ["Python", "Java", "JavaScript", "C++"];
var DESIGN_PATTERNS = [
  // CREATIONAL (5)
  {
    id: "singleton",
    name: "Singleton",
    category: "Creational",
    oneLiner: "Makes sure a class only ever has one shared instance.",
    summary: "Sometimes your whole app should share a single object, like app settings or a database connection. Singleton stops new copies from being created and gives everyone the same one.",
    analogy: "A country only has one president at a time. Whenever someone asks to speak to the president, they get connected to that same office.",
    whenToUse: [
      "Sharing one configuration or settings object across an app",
      "Keeping a single logger or cache instance"
    ],
    whenNotToUse: "Avoid it when tests need clean, isolated copies, because shared state can cause hidden bugs.",
    exampleLanguage: "Python",
    exampleCode: `class Settings:
    _instance = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
            cls._instance.theme = "light"
        return cls._instance

a = Settings()
b = Settings()
print(a is b)  # True`
  },
  {
    id: "factory-method",
    name: "Factory Method",
    category: "Creational",
    oneLiner: "Lets a helper method decide which specific object to create.",
    summary: "Instead of calling constructors directly everywhere, you ask a factory function for what you need by name or type. Adding a new type later only changes the factory.",
    analogy: 'You tell a barista "make me a latte" instead of operating the espresso machine yourself.',
    whenToUse: [
      "Creating different versions of an object based on user input or settings",
      "Keeping object setup code in one easy-to-find place"
    ],
    whenNotToUse: "Skip it if you only ever create one simple type of object that never changes.",
    exampleLanguage: "JavaScript",
    exampleCode: `function createNotification(type) {
  if (type === "email") {
    return { send: (msg) => console.log("Email:", msg) };
  }
  if (type === "sms") {
    return { send: (msg) => console.log("SMS:", msg) };
  }
  throw new Error("Unknown type");
}

const alert = createNotification("email");
alert.send("Welcome!");`
  },
  {
    id: "abstract-factory",
    name: "Abstract Factory",
    category: "Creational",
    oneLiner: "Creates matching families of related objects together.",
    summary: "When you need several objects that must match each other\u2014like a button and checkbox for the same theme\u2014an Abstract Factory builds the whole matching set.",
    analogy: "Buying a matching bedroom furniture set from one store so the bed, dresser, and nightstand share the same wood and style.",
    whenToUse: [
      "Supporting multiple visual themes (Light vs. Dark) or operating systems",
      "Guaranteeing related objects always fit together"
    ],
    whenNotToUse: "Overkill when you only have one or two objects with no matching sets.",
    exampleLanguage: "JavaScript",
    exampleCode: `const lightTheme = {
  button: () => ({ style: "white-bg" }),
  input: () => ({ border: "light-gray" }),
};

const darkTheme = {
  button: () => ({ style: "slate-bg" }),
  input: () => ({ border: "dark-gray" }),
};

function renderForm(theme) {
  return { btn: theme.button(), field: theme.input() };
}`
  },
  {
    id: "builder",
    name: "Builder",
    category: "Creational",
    oneLiner: "Builds a complex object step by step in readable order.",
    summary: "When a constructor needs ten arguments and half are optional, Builder lets you set only the parts you care about using clear, chained methods.",
    analogy: "Ordering a custom sandwich: pick bread, add cheese, skip onions, toast it, and wrap it up.",
    whenToUse: [
      "Creating objects with many optional settings",
      "Avoiding confusing constructors like new User(a, b, null, null, true)"
    ],
    whenNotToUse: "Unnecessary for small objects with only two or three required fields.",
    exampleLanguage: "JavaScript",
    exampleCode: `class QueryBuilder {
  constructor() { this.parts = {}; }
  from(table) { this.parts.table = table; return this; }
  where(filter) { this.parts.filter = filter; return this; }
  limit(n) { this.parts.limit = n; return this; }
  build() { return this.parts; }
}

const query = new QueryBuilder().from("users").limit(10).build();`
  },
  {
    id: "prototype",
    name: "Prototype",
    category: "Creational",
    oneLiner: "Makes new objects by cloning an existing template.",
    summary: "Instead of building an expensive or complicated object from scratch every time, you keep one ready copy and duplicate it whenever you need another.",
    analogy: "Photocopying a blank worksheet instead of retyping the whole page for every student.",
    whenToUse: [
      "Duplicating objects that are slow or tricky to configure from scratch",
      "Spawning similar game items or document templates"
    ],
    whenNotToUse: "Be careful when objects hold nested links to files or network sockets that cannot be copied safely.",
    exampleLanguage: "Python",
    exampleCode: `import copy

base_enemy = {"hp": 100, "speed": 5, "items": ["shield"]}
goblin = copy.deepcopy(base_enemy)
goblin["speed"] = 8`
  },
  // STRUCTURAL (7)
  {
    id: "adapter",
    name: "Adapter",
    category: "Structural",
    oneLiner: "Translates one class interface so another class can use it.",
    summary: "When two pieces of code do the right job but have mismatched method names or data shapes, an Adapter sits in the middle and translates between them.",
    analogy: "A travel power plug adapter lets your laptop charger fit into a wall socket in another country.",
    whenToUse: [
      "Connecting your app to a third-party library with a different format",
      "Reusing older code without rewriting it"
    ],
    whenNotToUse: "Do not add an adapter if you control both sides and can simply rename the method directly.",
    exampleLanguage: "JavaScript",
    exampleCode: `// Old API uses sendText(to, body)
const oldSms = { sendText: (to, body) => console.log(to, body) };

// Adapter matches our app's notify(msg) shape
const smsAdapter = {
  notify: (msg) => oldSms.sendText(msg.phone, msg.text),
};`
  },
  {
    id: "bridge",
    name: "Bridge",
    category: "Structural",
    oneLiner: "Splits a big concept into two independent parts that can grow separately.",
    summary: "Instead of creating a huge grid of subclasses like RedCircle, BlueCircle, RedSquare, and BlueSquare, you connect a Shape to a Color object.",
    analogy: "A TV remote (the controls) works with different TVs (the devices) so you can upgrade either one independently.",
    whenToUse: [
      "Avoiding an explosion of subclasses when two traits vary independently",
      "Swapping low-level drivers without changing high-level features"
    ],
    whenNotToUse: "Skip it when your class only varies in one simple way.",
    exampleLanguage: "Python",
    exampleCode: `class Shape:
    def __init__(self, color):
        self.color = color

class Circle(Shape):
    def describe(self):
        return f"{self.color.name} circle"`
  },
  {
    id: "composite",
    name: "Composite",
    category: "Structural",
    oneLiner: "Treats single items and groups of items the same way.",
    summary: "Helpful for tree-like data where a container can hold both single items and smaller containers, letting you call one method on the whole tree.",
    analogy: 'A folder on your computer can hold files or more folders, and "check size" works on both.',
    whenToUse: [
      "Working with file systems, menus, or nested UI components",
      "Applying an action to a single item or a nested group identically"
    ],
    whenNotToUse: "Avoid forcing unrelated items into a tree structure if your data is flat.",
    exampleLanguage: "JavaScript",
    exampleCode: `const file = (size) => ({ getSize: () => size });
const folder = (items) => ({
  getSize: () => items.reduce((sum, item) => sum + item.getSize(), 0),
});

const root = folder([file(10), folder([file(20), file(5)])]);
console.log(root.getSize()); // 35`
  },
  {
    id: "decorator",
    name: "Decorator",
    category: "Structural",
    oneLiner: "Wraps an object to stack extra features on top without changing it.",
    summary: "Instead of making a dozen subclasses for every combination of options, you wrap the base object in layers that each add one small behavior.",
    analogy: "Putting on a sweater, then a raincoat, when the weather gets cold and wet\u2014you stay the same person underneath.",
    whenToUse: [
      "Adding optional logging, caching, or formatting around an existing service",
      "Combining features in flexible orders at runtime"
    ],
    whenNotToUse: "Avoid stacking too many layers if the order becomes hard for teammates to trace.",
    exampleLanguage: "JavaScript",
    exampleCode: `function coffee() { return 3; }
function withMilk(fn) { return () => fn() + 1; }
function withVanilla(fn) { return () => fn() + 0.5; }

const order = withVanilla(withMilk(coffee));
console.log(order()); // 4.5`
  },
  {
    id: "facade",
    name: "Facade",
    category: "Structural",
    oneLiner: "Gives a simple front door to a complicated set of steps.",
    summary: "A Facade wraps several confusing subsystems behind one clean helper method so callers do not have to remember every detail.",
    analogy: 'Pressing "Start" on a microwave hides the timer, fan, light, and power controller inside.',
    whenToUse: [
      "Simplifying a messy multi-step library or checkout flow",
      "Giving beginners or outside teams a friendly public API"
    ],
    whenNotToUse: "Do not turn a Facade into a giant object that does everything in your entire app.",
    exampleLanguage: "Python",
    exampleCode: `class CheckoutFacade:
    def complete_order(self, cart, card):
        inventory.reserve(cart)
        payment.charge(card, cart.total)
        mailer.send_receipt(cart.email)`
  },
  {
    id: "flyweight",
    name: "Flyweight",
    category: "Structural",
    oneLiner: "Saves memory by sharing common data across many similar objects.",
    summary: "When an app needs thousands of similar objects, Flyweight stores the repeated parts once and passes only the unique bits (like position) each time.",
    analogy: 'A book prints the letter "A" thousands of times using one font outline instead of drawing a unique picture every time.',
    whenToUse: [
      "Rendering thousands of particles, trees, or icons efficiently",
      "When memory usage is actually slowing your program down"
    ],
    whenNotToUse: "Do not add it early if memory is not a problem\u2014it adds extra bookkeeping.",
    exampleLanguage: "JavaScript",
    exampleCode: `const sharedStyles = new Map();
function getTreeType(kind) {
  if (!sharedStyles.has(kind)) {
    sharedStyles.set(kind, { kind, texture: "heavy-image-data" });
  }
  return sharedStyles.get(kind);
}`
  },
  {
    id: "proxy",
    name: "Proxy",
    category: "Structural",
    oneLiner: "Acts as a stand-in to control access, caching, or lazy loading.",
    summary: "A Proxy looks just like the real object, so callers use it normally\u2014while the Proxy checks permissions, caches results, or delays expensive work.",
    analogy: "A reception desk greets visitors, checks their badge, and decides when to let them into the office.",
    whenToUse: [
      "Adding permission checks or caching without editing the core class",
      "Loading heavy files only when they are actually needed"
    ],
    whenNotToUse: "Skip it if direct access is already safe and fast.",
    exampleLanguage: "JavaScript",
    exampleCode: `function withCache(fetchUser) {
  const cache = new Map();
  return (id) => {
    if (!cache.has(id)) cache.set(id, fetchUser(id));
    return cache.get(id);
  };
}`
  },
  // BEHAVIORAL (11)
  {
    id: "chain-of-responsibility",
    name: "Chain of Responsibility",
    category: "Behavioral",
    oneLiner: "Passes a request along a line of handlers until one takes it.",
    summary: "Each step either handles the request or passes it to the next step in the chain. You can reorder or add steps easily without big if/else blocks.",
    analogy: "Calling customer support: the automated menu hands you to a helper, who can escalate you to a manager if needed.",
    whenToUse: [
      "Middleware pipelines (auth, logging, rate limits)",
      "Approval workflows with multiple levels"
    ],
    whenNotToUse: "Be sure to have a clear final fallback so requests do not vanish unhandled.",
    exampleLanguage: "JavaScript",
    exampleCode: `const checks = [
  (req) => (!req.user ? "Sign in required" : null),
  (req) => (!req.isAdmin ? "Admin only" : null),
];
function runChain(req) {
  for (const check of checks) {
    const err = check(req);
    if (err) return err;
  }
  return "Allowed";
}`
  },
  {
    id: "command",
    name: "Command",
    category: "Behavioral",
    oneLiner: "Turns an action into a standalone object you can queue or undo.",
    summary: 'Wrapping an action like "delete line" or "turn on light" inside an object lets you store a history list, replay tasks, or add undo/redo easily.',
    analogy: "A restaurant order slip written on paper\u2014it waits on the counter, can be passed to the chef, or canceled before cooking.",
    whenToUse: [
      "Building undo and redo features in an editor",
      "Queuing background jobs or scheduling actions"
    ],
    whenNotToUse: "Overkill if you just need a simple direct function call.",
    exampleLanguage: "Python",
    exampleCode: `class AddTextCommand:
    def __init__(self, doc, text):
        self.doc = doc
        self.text = text
    def execute(self):
        self.doc.append(self.text)
    def undo(self):
        self.doc.pop()`
  },
  {
    id: "interpreter",
    name: "Interpreter",
    category: "Behavioral",
    oneLiner: "Defines simple rules to read and run a tiny custom language.",
    summary: "Turns text expressions (like simple search filters or math formulas) into small rule objects that can evaluate themselves.",
    analogy: "Reading sheet music: each symbol stands for a clear rule that tells the musician what note to play.",
    whenToUse: [
      "Small search filters, math rules, or simple query syntax"
    ],
    whenNotToUse: "Use a real parser library if your language gets complex\u2014Interpreter gets hard to maintain quickly.",
    exampleLanguage: "JavaScript",
    exampleCode: `const equals = (key, value) => (item) => item[key] === value;
const and = (a, b) => (item) => a(item) && b(item);

const rule = and(equals("role", "student"), equals("active", true));`
  },
  {
    id: "iterator",
    name: "Iterator",
    category: "Behavioral",
    oneLiner: "Lets you loop through items one by one without exposing how they are stored.",
    summary: "Whether data lives in an array, tree, or database page, an Iterator gives you a simple next() method so looping code stays clean and uniform.",
    analogy: "Flipping through a photo album one page at a time without needing to know how the binding was glued.",
    whenToUse: [
      "Looping over custom collections, trees, or paginated API results",
      "Hiding internal array or map structures from outside code"
    ],
    whenNotToUse: "Most modern languages already give you built-in iterators for standard lists.",
    exampleLanguage: "Python",
    exampleCode: `def count_up_to(n):
    current = 1
    while current <= n:
        yield current
        current += 1

for num in count_up_to(3):
    print(num)`
  },
  {
    id: "mediator",
    name: "Mediator",
    category: "Behavioral",
    oneLiner: "Moves tangled object-to-object chatter into one central coordinator.",
    summary: "Instead of every component holding references to every other component, they all talk to one Mediator that decides who gets notified.",
    analogy: "An air traffic control tower coordinates planes so pilots do not have to radio every other plane directly.",
    whenToUse: [
      "Chat rooms, group notifications, or complex forms where inputs affect each other"
    ],
    whenNotToUse: "Watch out so the mediator does not grow into a massive tangled class itself.",
    exampleLanguage: "JavaScript",
    exampleCode: `class ChatRoom {
  constructor() { this.users = []; }
  join(user) { this.users.push(user); }
  broadcast(from, text) {
    this.users
      .filter((u) => u !== from)
      .forEach((u) => u.receive(from.name, text));
  }
}`
  },
  {
    id: "memento",
    name: "Memento",
    category: "Behavioral",
    oneLiner: "Saves and restores snapshots of an object without exposing its insides.",
    summary: "Lets an object hand out a sealed save-state package so you can jump back to an earlier version whenever you want.",
    analogy: "Video game checkpoints let you reload right before a tricky boss fight.",
    whenToUse: [
      "Checkpoints, drafts, or simple undo snapshots"
    ],
    whenNotToUse: "Can use a lot of memory if you save huge objects on every tiny keystroke.",
    exampleLanguage: "JavaScript",
    exampleCode: `class Note {
  constructor(text = "") { this.text = text; }
  save() { return { text: this.text }; }
  restore(snapshot) { this.text = snapshot.text; }
}`
  },
  {
    id: "observer",
    name: "Observer",
    category: "Behavioral",
    oneLiner: "Automatically notifies subscribers whenever something changes.",
    summary: "A subject keeps a list of listeners. When its state updates, it sends an alert to everyone subscribed\u2014no constant checking required.",
    analogy: "Subscribing to a YouTube channel: whenever a new video drops, every subscriber gets a notification automatically.",
    whenToUse: [
      "UI updates when data changes",
      "Email alerts, stock tickers, and event listeners"
    ],
    whenNotToUse: "Remember to unsubscribe old listeners so they do not stay stuck in memory.",
    exampleLanguage: "Python",
    exampleCode: `class NewsFeed:
    def __init__(self):
        self.subscribers = []
    def subscribe(self, fn):
        self.subscribers.append(fn)
    def publish(self, story):
        for fn in self.subscribers:
            fn(story)`
  },
  {
    id: "state",
    name: "State",
    category: "Behavioral",
    oneLiner: "Changes an object\u2019s behavior based on its current mode or state.",
    summary: "Instead of giant if/else checks on a status string, each state (like Draft, Review, Published) lives in its own small class with its own rules.",
    analogy: "A smartphone screen behaves differently when it is locked, unlocked, or in airplane mode.",
    whenToUse: [
      "Objects with clear modes like orders (Pending, Paid, Shipped) or media players"
    ],
    whenNotToUse: "Keep it simple with a plain if statement when there are only two trivial states.",
    exampleLanguage: "JavaScript",
    exampleCode: `const states = {
  idle: { press: () => "playing" },
  playing: { press: () => "paused" },
  paused: { press: () => "playing" },
};
let mode = "idle";
mode = states[mode].press(); // "playing"`
  },
  {
    id: "strategy",
    name: "Strategy",
    category: "Behavioral",
    oneLiner: "Lets you swap algorithms or rules easily at runtime.",
    summary: "Puts different ways to do the same task\u2014like sorting or calculating shipping\u2014into interchangeable functions or classes with the same signature.",
    analogy: "Choosing driving, biking, or walking in a maps app: the destination is the same, only the route strategy changes.",
    whenToUse: [
      "Multiple payment methods, discount rules, or sorting options",
      "Cleaning up long switch statements that pick a formula"
    ],
    whenNotToUse: "Do not create strategies if you only have one algorithm that never changes.",
    exampleLanguage: "Python",
    exampleCode: `def standard_shipping(weight): return weight * 2
def express_shipping(weight): return weight * 5

def calculate_total(weight, strategy):
    return strategy(weight)

print(calculate_total(3, express_shipping))  # 15`
  },
  {
    id: "template-method",
    name: "Template Method",
    category: "Behavioral",
    oneLiner: "Sets a fixed recipe skeleton while letting subclasses fill in a few steps.",
    summary: "A base class defines the overall order of steps, and child classes customize just the specific step that differs.",
    analogy: "Making hot drinks: boil water, brew (tea bag or coffee grounds), pour in cup, add extras.",
    whenToUse: [
      "Reports or data importers that share the exact same sequence of steps"
    ],
    whenNotToUse: "Prefer Strategy if you want to swap the entire behavior freely without inheritance.",
    exampleLanguage: "Python",
    exampleCode: `class Report:
    def generate(self):
        data = self.fetch()
        return self.format(data)
    def fetch(self):
        return ["item1", "item2"]
    def format(self, data):
        raise NotImplementedError()`
  },
  {
    id: "visitor",
    name: "Visitor",
    category: "Behavioral",
    oneLiner: "Adds new operations to existing objects without changing their classes.",
    summary: "When you have stable data types (like headings, paragraphs, images) and frequently add new tasks (export HTML, export Markdown, word count), Visitor keeps each task grouped together.",
    analogy: "An insurance agent visits a house, a factory, and a school\u2014each building stays unchanged while the agent does their custom check.",
    whenToUse: [
      "Working with stable syntax trees or document blocks where operations change often"
    ],
    whenNotToUse: "Avoid it if you keep adding new data types, because every visitor must be updated.",
    exampleLanguage: "JavaScript",
    exampleCode: `const wordCountVisitor = {
  text: (node) => node.value.split(" ").length,
  image: () => 0,
};
const nodes = [{ type: "text", value: "hello world" }, { type: "image" }];
const total = nodes.reduce((n, node) => n + wordCountVisitor[node.type](node), 0);`
  }
];

// shared/openapi.ts
function buildOpenApiSpec(serverUrl) {
  return {
    openapi: "3.1.0",
    info: {
      title: "PatternPilot Public API",
      version: "1.0.0",
      description: "Beginner-friendly API for identifying software design patterns, recommending solutions, spotting anti-patterns, and refactoring messy code."
    },
    servers: [{ url: serverUrl, description: "PatternPilot API Server" }],
    components: {
      securitySchemes: {
        ApiKeyAuth: {
          type: "apiKey",
          in: "header",
          name: "x-api-key",
          description: "API key listed in the server API_KEYS environment variable."
        }
      },
      schemas: {
        ErrorResponse: {
          type: "object",
          required: ["error"],
          properties: {
            error: {
              type: "object",
              required: ["code", "message"],
              properties: {
                code: { type: "string", example: "INVALID_INPUT" },
                message: {
                  type: "string",
                  example: "Please provide valid code under 6,000 characters."
                }
              }
            }
          }
        },
        Language: {
          type: "string",
          enum: ["Python", "Java", "JavaScript", "C++"]
        }
      }
    },
    paths: {
      "/api/v1/health": {
        get: {
          summary: "Health check",
          description: "Returns server status and API version. No API key required.",
          responses: {
            "200": {
              description: "Service is healthy",
              content: {
                "application/json": {
                  example: { status: "ok", service: "PatternPilot API", version: "1.0.0" }
                }
              }
            }
          }
        }
      },
      "/api/v1/patterns": {
        get: {
          summary: "List all 23 Gang of Four design patterns",
          description: "Returns all classic design patterns grouped with plain-English summaries and analogies. No API key required.",
          responses: {
            "200": {
              description: "List of 23 design patterns"
            }
          }
        }
      },
      "/api/v1/identify": {
        post: {
          summary: "Identify the design pattern in code",
          security: [{ ApiKeyAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["code", "language"],
                  properties: {
                    code: { type: "string", maxLength: 6e3 },
                    language: { $ref: "#/components/schemas/Language" }
                  }
                }
              }
            }
          },
          responses: {
            "200": { description: "Pattern identified successfully" },
            "400": { description: "Invalid input" },
            "401": { description: "Missing API key" },
            "403": { description: "Invalid API key" },
            "429": { description: "Rate limit exceeded (20 requests per minute)" },
            "500": { description: "Internal or AI parsing error" }
          }
        }
      },
      "/api/v1/recommend": {
        post: {
          summary: "Recommend design patterns for a problem",
          security: [{ ApiKeyAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["problem"],
                  properties: {
                    problem: { type: "string", maxLength: 2e3 },
                    language: { $ref: "#/components/schemas/Language" }
                  }
                }
              }
            }
          },
          responses: {
            "200": { description: "Recommendations generated successfully" },
            "400": { description: "Invalid input" },
            "401": { description: "Missing API key" },
            "403": { description: "Invalid API key" },
            "429": { description: "Rate limit exceeded" },
            "500": { description: "Internal or AI parsing error" }
          }
        }
      },
      "/api/v1/antipatterns": {
        post: {
          summary: "Find anti-patterns and bad habits in code",
          security: [{ ApiKeyAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["code", "language"],
                  properties: {
                    code: { type: "string", maxLength: 6e3 },
                    language: { $ref: "#/components/schemas/Language" }
                  }
                }
              }
            }
          },
          responses: {
            "200": { description: "Anti-patterns analyzed successfully" },
            "400": { description: "Invalid input" },
            "401": { description: "Missing API key" },
            "403": { description: "Invalid API key" },
            "429": { description: "Rate limit exceeded" },
            "500": { description: "Internal or AI parsing error" }
          }
        }
      },
      "/api/v1/refactor": {
        post: {
          summary: "Refactor messy code using a chosen pattern",
          security: [{ ApiKeyAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["code", "language", "pattern"],
                  properties: {
                    code: { type: "string", maxLength: 6e3 },
                    language: { $ref: "#/components/schemas/Language" },
                    pattern: { type: "string", maxLength: 100 }
                  }
                }
              }
            }
          },
          responses: {
            "200": { description: "Refactored code generated successfully" },
            "400": { description: "Invalid input" },
            "401": { description: "Missing API key" },
            "403": { description: "Invalid API key" },
            "429": { description: "Rate limit exceeded" },
            "500": { description: "Internal or AI parsing error" }
          }
        }
      }
    }
  };
}

// server/createApiApp.ts
dotenv.config({ path: ".env.local" });
dotenv.config();
var RATE_LIMIT_MAX = 20;
var RATE_LIMIT_WINDOW_MS = 6e4;
var MAX_CODE_LENGTH = 6e3;
var MAX_PROBLEM_LENGTH = 2e3;
var GEMINI_MODEL = "gemini-3.5-flash-lite";
function getAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY_MISSING");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } }
  });
}
function sendError(res, status, code, message) {
  return res.status(status).json({
    error: { code, message }
  });
}
function getValidApiKeys() {
  const raw = process.env.API_KEYS || "";
  return raw.split(",").map((k) => k.trim()).filter(Boolean);
}
function secureEquals(a, b) {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
function isValidApiKey(candidate) {
  const keys = getValidApiKeys();
  const demoKey = (process.env.DEMO_API_KEY || "").trim();
  const allowed = demoKey ? [...keys, demoKey] : keys;
  let matched = false;
  for (const key of allowed) {
    if (secureEquals(candidate, key)) {
      matched = true;
    }
  }
  return matched;
}
var rateBuckets = /* @__PURE__ */ new Map();
function checkRateLimit(bucketKey) {
  const now = Date.now();
  const cutoff = now - RATE_LIMIT_WINDOW_MS;
  const timestamps = (rateBuckets.get(bucketKey) || []).filter((t) => t > cutoff);
  if (timestamps.length >= RATE_LIMIT_MAX) {
    const oldest = timestamps[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + RATE_LIMIT_WINDOW_MS - now) / 1e3));
    rateBuckets.set(bucketKey, timestamps);
    return { allowed: false, retryAfterSeconds, remaining: 0 };
  }
  timestamps.push(now);
  rateBuckets.set(bucketKey, timestamps);
  return {
    allowed: true,
    retryAfterSeconds: 0,
    remaining: Math.max(0, RATE_LIMIT_MAX - timestamps.length)
  };
}
var languageSchema = z.enum(ALLOWED_LANGUAGES);
var identifySchema = z.object({
  code: z.string().trim().min(5, "Please paste a little more code so we can analyze it.").max(MAX_CODE_LENGTH, `Code must be ${MAX_CODE_LENGTH} characters or fewer.`),
  language: languageSchema
});
var recommendSchema = z.object({
  problem: z.string().trim().min(10, "Please describe your problem in a short sentence or two.").max(MAX_PROBLEM_LENGTH, `Problem description must be ${MAX_PROBLEM_LENGTH} characters or fewer.`),
  language: languageSchema.optional().default("Python")
});
var antipatternSchema = z.object({
  code: z.string().trim().min(5, "Please paste a little more code so we can inspect it.").max(MAX_CODE_LENGTH, `Code must be ${MAX_CODE_LENGTH} characters or fewer.`),
  language: languageSchema
});
var refactorSchema = z.object({
  code: z.string().trim().min(5, "Please paste a little more code to refactor.").max(MAX_CODE_LENGTH, `Code must be ${MAX_CODE_LENGTH} characters or fewer.`),
  language: languageSchema,
  pattern: z.string().trim().min(2, "Please provide the design pattern name.").max(100, "Pattern name is too long.")
});
function extractJsonObject(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const tryParse = (text) => {
    try {
      const parsed = JSON.parse(text);
      return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  };
  const direct = tryParse(trimmed);
  if (direct) return direct;
  const unfenced = trimmed.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  const fromFenced = tryParse(unfenced);
  if (fromFenced) return fromFenced;
  const start = unfenced.indexOf("{");
  const end = unfenced.lastIndexOf("}");
  if (start !== -1 && end > start) {
    return tryParse(unfenced.slice(start, end + 1));
  }
  return null;
}
function normalizePercentage(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  const scaled = num <= 1 ? num * 100 : num;
  return Math.max(0, Math.min(100, Math.round(scaled)));
}
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
function isTransientUpstreamError(err) {
  const msg = err instanceof Error ? err.message : String(err);
  const status = typeof err === "object" && err && "status" in err ? Number(err.status) : NaN;
  if (status === 429 && /per day/i.test(msg)) return false;
  if (status === 500 || status === 502 || status === 503 || status === 504) return true;
  if (/ECONNRESET|ETIMEDOUT|fetch failed|UNAVAILABLE|temporarily unavailable/i.test(msg)) return true;
  return false;
}
async function callGeminiJson(params) {
  const ai = getAiClient();
  let lastRaw = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const inputPrompt = attempt === 0 ? params.prompt : `${params.prompt}

IMPORTANT: Return ONLY a single valid JSON object matching the schema with no markdown fences or extra text.`;
    try {
      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        system_instruction: params.systemInstruction,
        input: inputPrompt,
        generation_config: { thinking_level: "low" },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: params.schema
        },
        store: false
      });
      lastRaw = interaction.output_text || "";
      const parsed = extractJsonObject(lastRaw);
      if (parsed) return parsed;
    } catch (err) {
      if (attempt === 0 && isTransientUpstreamError(err)) {
        await sleep(700);
        continue;
      }
      throw err;
    }
  }
  throw new Error(`INVALID_AI_JSON:${lastRaw.slice(0, 120)}`);
}
async function handleIdentify(body, res) {
  const parsed = identifySchema.safeParse(body);
  if (!parsed.success) {
    return sendError(
      res,
      400,
      "INVALID_INPUT",
      parsed.error.issues[0]?.message || "Invalid request input."
    );
  }
  const { code, language } = parsed.data;
  const schema = {
    type: "object",
    properties: {
      pattern: { type: "string" },
      category: { type: "string", enum: ["Creational", "Structural", "Behavioral", "None"] },
      confidence: {
        type: "integer",
        description: "Percentage from 0 to 100 (for example 95, not 0.95)."
      },
      summary: { type: "string" },
      why: { type: "string" },
      keyClues: { type: "array", items: { type: "string" } },
      mermaid: { type: "string" }
    },
    required: ["pattern", "category", "confidence", "summary", "why", "keyClues", "mermaid"]
  };
  const result = await callGeminiJson({
    systemInstruction: 'You are PatternPilot, a friendly programming tutor helping students spot software design patterns. Avoid heavy jargon and explain any technical term in one short line. Return strict JSON. For "confidence", return an integer from 0 to 100. For "mermaid", return a short, valid multi-line Mermaid classDiagram (starting with "classDiagram\\n", with each class/method/relation on its own line separated by \\n), simple class names, no special symbols, and no backticks; keep it under 12 lines.',
    prompt: `Analyze this ${language} code and identify the main software design pattern (or "No clear pattern" with category "None" if none applies):

${code}`,
    schema
  });
  const confidence = normalizePercentage(result.confidence);
  const keyClues = Array.isArray(result.keyClues) ? result.keyClues.map((c) => String(c)) : [];
  return res.status(200).json({
    pattern: String(result.pattern || "No clear pattern"),
    category: String(result.category || "None"),
    confidence,
    summary: String(result.summary || ""),
    why: String(result.why || ""),
    keyClues,
    mermaid: typeof result.mermaid === "string" ? result.mermaid : "",
    language
  });
}
async function handleRecommend(body, res) {
  const parsed = recommendSchema.safeParse(body);
  if (!parsed.success) {
    return sendError(
      res,
      400,
      "INVALID_INPUT",
      parsed.error.issues[0]?.message || "Invalid request input."
    );
  }
  const { problem, language } = parsed.data;
  const schema = {
    type: "object",
    properties: {
      recommendations: {
        type: "array",
        items: {
          type: "object",
          properties: {
            pattern: { type: "string" },
            category: { type: "string", enum: ["Creational", "Structural", "Behavioral"] },
            fitScore: {
              type: "integer",
              description: "Fit percentage from 0 to 100 (for example 95, not 0.95 or 9.5)."
            },
            whyItFits: { type: "string" },
            whenNotToUse: { type: "string" },
            exampleCode: { type: "string" }
          },
          required: ["pattern", "category", "fitScore", "whyItFits", "whenNotToUse", "exampleCode"]
        }
      },
      mermaid: { type: "string" },
      beginnerTip: { type: "string" }
    },
    required: ["recommendations", "mermaid", "beginnerTip"]
  };
  const result = await callGeminiJson({
    systemInstruction: 'You are PatternPilot, a friendly tutor helping beginners pick the right software design pattern. Recommend 1 to 2 best-fitting Gang of Four patterns. Use simple everyday English. For "fitScore", always return an integer percentage from 0 to 100 (such as 95). Format exampleCode with proper indentation and newlines (\\n) so it reads like real well-formatted source code, never on one single line. For "mermaid", return a simple valid multi-line Mermaid classDiagram (each class, member, and arrow on its own line separated by \\n), under 12 lines, no backticks.',
    prompt: `A student described this problem:
"${problem}"

Please recommend the best design pattern(s) and write example code in ${language}.`,
    schema
  });
  const rawRecs = Array.isArray(result.recommendations) ? result.recommendations : [];
  const recommendations = rawRecs.map((rec) => {
    const r = typeof rec === "object" && rec !== null ? rec : {};
    return {
      pattern: String(r.pattern || ""),
      category: String(r.category || "Behavioral"),
      fitScore: normalizePercentage(r.fitScore),
      whyItFits: String(r.whyItFits || ""),
      whenNotToUse: String(r.whenNotToUse || ""),
      exampleCode: String(r.exampleCode || "")
    };
  });
  return res.status(200).json({
    recommendations,
    mermaid: typeof result.mermaid === "string" ? result.mermaid : "",
    beginnerTip: typeof result.beginnerTip === "string" ? result.beginnerTip : "",
    language
  });
}
async function handleAntipatterns(body, res) {
  const parsed = antipatternSchema.safeParse(body);
  if (!parsed.success) {
    return sendError(
      res,
      400,
      "INVALID_INPUT",
      parsed.error.issues[0]?.message || "Invalid request input."
    );
  }
  const { code, language } = parsed.data;
  const schema = {
    type: "object",
    properties: {
      summary: { type: "string" },
      issues: {
        type: "array",
        items: {
          type: "object",
          properties: {
            name: { type: "string" },
            severity: { type: "string", enum: ["low", "medium", "high"] },
            explanation: { type: "string" },
            fixHint: { type: "string" }
          },
          required: ["name", "severity", "explanation", "fixHint"]
        }
      },
      suggestedPattern: { type: "string" },
      suggestedCategory: { type: "string", enum: ["Creational", "Structural", "Behavioral", "None"] }
    },
    required: ["summary", "issues", "suggestedPattern", "suggestedCategory"]
  };
  const result = await callGeminiJson({
    systemInstruction: 'You are PatternPilot, a kind code reviewer teaching students how to clean up messy code. List 2 to 5 concrete bad habits (anti-patterns) found in the code using friendly, encouraging words. Severity must be "low", "medium", or "high". Suggest the single most helpful design pattern for cleaning it up.',
    prompt: `Inspect this ${language} code for anti-patterns and bad habits:

${code}`,
    schema
  });
  const rawIssues = Array.isArray(result.issues) ? result.issues : [];
  const issues = rawIssues.map((issue) => {
    const i = typeof issue === "object" && issue !== null ? issue : {};
    const sev = String(i.severity || "medium").toLowerCase();
    return {
      name: String(i.name || "Code smell"),
      severity: sev === "low" || sev === "high" ? sev : "medium",
      explanation: String(i.explanation || ""),
      fixHint: String(i.fixHint || "")
    };
  });
  return res.status(200).json({
    summary: String(result.summary || ""),
    issues,
    suggestedPattern: String(result.suggestedPattern || ""),
    suggestedCategory: String(result.suggestedCategory || "None"),
    language
  });
}
async function handleRefactor(body, res) {
  const parsed = refactorSchema.safeParse(body);
  if (!parsed.success) {
    return sendError(
      res,
      400,
      "INVALID_INPUT",
      parsed.error.issues[0]?.message || "Invalid request input."
    );
  }
  const { code, language, pattern } = parsed.data;
  const schema = {
    type: "object",
    properties: {
      refactoredCode: { type: "string" },
      changesSummary: { type: "array", items: { type: "string" } },
      mermaid: { type: "string" }
    },
    required: ["refactoredCode", "changesSummary", "mermaid"]
  };
  const result = await callGeminiJson({
    systemInstruction: 'You are PatternPilot, a friendly coding mentor. Rewrite the given messy code cleanly using the requested pattern or clean design principles. Format refactoredCode with proper indentation and newlines (\\n) so it reads like real clean source code, never on one line. For "mermaid", provide a short valid multi-line Mermaid classDiagram (each class, member, and arrow on its own line separated by \\n), under 12 lines, no backticks.',
    prompt: `Refactor this ${language} code using "${pattern}":

${code}`,
    schema
  });
  const changesSummary = Array.isArray(result.changesSummary) ? result.changesSummary.map((c) => String(c)) : [];
  return res.status(200).json({
    refactoredCode: String(result.refactoredCode || ""),
    changesSummary,
    mermaid: typeof result.mermaid === "string" ? result.mermaid : "",
    language,
    pattern
  });
}
function handleGeminiRouteError(err, res) {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg === "GEMINI_API_KEY_MISSING") {
    return sendError(
      res,
      500,
      "AI_NOT_CONFIGURED",
      "The AI service is not set up yet. Please add GEMINI_API_KEY to your server environment variables."
    );
  }
  if (/API_KEY_INVALID|PERMISSION_DENIED|\b403\b/i.test(msg)) {
    return sendError(
      res,
      500,
      "AI_KEY_INVALID",
      "The AI API key could not be verified. Please check GEMINI_API_KEY in your environment settings."
    );
  }
  if (/RESOURCE_EXHAUSTED|429|Rate limit/i.test(msg)) {
    const dailyCap = /per day/i.test(msg);
    return sendError(
      res,
      429,
      "AI_QUOTA_REACHED",
      dailyCap ? "The free daily AI quota has been reached. Please try again later or attach a billing-enabled API key." : "The AI service is busy right now. Please wait a few seconds and try again."
    );
  }
  if (/NOT_FOUND|\b404\b/i.test(msg)) {
    return sendError(
      res,
      500,
      "AI_MODEL_ERROR",
      "The selected AI model is currently unavailable. Please try again shortly."
    );
  }
  console.error("[PatternPilot API Error]", msg);
  return sendError(
    res,
    500,
    "AI_ERROR",
    "Could not finish analyzing that code right now. Please try again in a moment."
  );
}
function publicCors(req, res, next) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, x-api-key");
  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }
  return next();
}
function requireApiKey(req, res, next) {
  const apiKey = req.header("x-api-key")?.trim();
  if (!apiKey) {
    return sendError(
      res,
      401,
      "MISSING_API_KEY",
      'Please include your API key in the "x-api-key" header.'
    );
  }
  if (!isValidApiKey(apiKey)) {
    return sendError(
      res,
      403,
      "INVALID_API_KEY",
      'That API key is not valid. Double-check your "x-api-key" header and try again.'
    );
  }
  const limit = checkRateLimit(`key:${apiKey}`);
  res.setHeader("X-RateLimit-Limit", String(RATE_LIMIT_MAX));
  res.setHeader("X-RateLimit-Remaining", String(limit.remaining));
  if (!limit.allowed) {
    res.setHeader("Retry-After", String(limit.retryAfterSeconds));
    return sendError(
      res,
      429,
      "RATE_LIMIT_EXCEEDED",
      `You reached the limit of ${RATE_LIMIT_MAX} requests per minute. Please wait ${limit.retryAfterSeconds} seconds and try again.`
    );
  }
  return next();
}
function internalRateLimit(req, res, next) {
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  const limit = checkRateLimit(`web:${ip}`);
  if (!limit.allowed) {
    res.setHeader("Retry-After", String(limit.retryAfterSeconds));
    return sendError(
      res,
      429,
      "RATE_LIMIT_EXCEEDED",
      `You sent a lot of requests quickly! Please wait ${limit.retryAfterSeconds} seconds and try again.`
    );
  }
  return next();
}
function createApiApp() {
  const app2 = express();
  app2.set("trust proxy", 1);
  app2.use(express.json({ limit: "64kb" }));
  app2.use((err, _req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400) {
      return sendError(res, 400, "INVALID_JSON", "Request body must be valid JSON.");
    }
    return next(err);
  });
  const v1 = express.Router();
  v1.use(publicCors);
  v1.get("/health", (_req, res) => {
    res.json({ status: "ok", service: "PatternPilot API", version: "1.0.0" });
  });
  v1.get("/patterns", (_req, res) => {
    res.json({ count: DESIGN_PATTERNS.length, patterns: DESIGN_PATTERNS });
  });
  v1.get("/openapi.json", (req, res) => {
    const serverUrl = process.env.APP_URL || `${req.protocol}://${req.get("host")}`;
    res.json(buildOpenApiSpec(serverUrl));
  });
  v1.post("/identify", requireApiKey, async (req, res) => {
    try {
      await handleIdentify(req.body, res);
    } catch (err) {
      handleGeminiRouteError(err, res);
    }
  });
  v1.post("/recommend", requireApiKey, async (req, res) => {
    try {
      await handleRecommend(req.body, res);
    } catch (err) {
      handleGeminiRouteError(err, res);
    }
  });
  v1.post("/antipatterns", requireApiKey, async (req, res) => {
    try {
      await handleAntipatterns(req.body, res);
    } catch (err) {
      handleGeminiRouteError(err, res);
    }
  });
  v1.post("/refactor", requireApiKey, async (req, res) => {
    try {
      await handleRefactor(req.body, res);
    } catch (err) {
      handleGeminiRouteError(err, res);
    }
  });
  app2.use("/api/v1", v1);
  const internal = express.Router();
  internal.use(internalRateLimit);
  internal.post("/identify", async (req, res) => {
    try {
      await handleIdentify(req.body, res);
    } catch (err) {
      handleGeminiRouteError(err, res);
    }
  });
  internal.post("/recommend", async (req, res) => {
    try {
      await handleRecommend(req.body, res);
    } catch (err) {
      handleGeminiRouteError(err, res);
    }
  });
  internal.post("/antipatterns", async (req, res) => {
    try {
      await handleAntipatterns(req.body, res);
    } catch (err) {
      handleGeminiRouteError(err, res);
    }
  });
  internal.post("/refactor", async (req, res) => {
    try {
      await handleRefactor(req.body, res);
    } catch (err) {
      handleGeminiRouteError(err, res);
    }
  });
  app2.use("/api/internal", internal);
  app2.use("/api", (_req, res) => {
    sendError(res, 404, "NOT_FOUND", "That API endpoint does not exist.");
  });
  return app2;
}

// server/vercelEntry.ts
var app = createApiApp();
var vercelEntry_default = app;
export {
  vercelEntry_default as default
};
