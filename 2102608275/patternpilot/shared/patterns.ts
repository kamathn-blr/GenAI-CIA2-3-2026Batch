export type PatternCategory = 'Creational' | 'Structural' | 'Behavioral';

export interface DesignPattern {
  id: string;
  name: string;
  category: PatternCategory;
  oneLiner: string;
  summary: string;
  analogy: string;
  whenToUse: string[];
  whenNotToUse: string;
  exampleCode: string;
  exampleLanguage: 'Python' | 'JavaScript' | 'Java' | 'C++';
}

export const ALLOWED_LANGUAGES = ['Python', 'Java', 'JavaScript', 'C++'] as const;
export type SupportedLanguage = (typeof ALLOWED_LANGUAGES)[number];

export const CATEGORY_META: Record<
  PatternCategory,
  { label: string; description: string; colorName: string }
> = {
  Creational: {
    label: 'Creational',
    description: 'Smart ways to build and set up objects without messy setup code.',
    colorName: 'purple',
  },
  Structural: {
    label: 'Structural',
    description: 'Neat ways to connect classes and objects so they work together cleanly.',
    colorName: 'blue',
  },
  Behavioral: {
    label: 'Behavioral',
    description: 'Clear rules for how objects talk to each other and share responsibilities.',
    colorName: 'orange',
  },
};

export const DESIGN_PATTERNS: DesignPattern[] = [
  // CREATIONAL (5)
  {
    id: 'singleton',
    name: 'Singleton',
    category: 'Creational',
    oneLiner: 'Makes sure a class only ever has one shared instance.',
    summary:
      'Sometimes your whole app should share a single object, like app settings or a database connection. Singleton stops new copies from being created and gives everyone the same one.',
    analogy:
      'A country only has one president at a time. Whenever someone asks to speak to the president, they get connected to that same office.',
    whenToUse: [
      'Sharing one configuration or settings object across an app',
      'Keeping a single logger or cache instance',
    ],
    whenNotToUse:
      'Avoid it when tests need clean, isolated copies, because shared state can cause hidden bugs.',
    exampleLanguage: 'Python',
    exampleCode: `class Settings:
    _instance = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
            cls._instance.theme = "light"
        return cls._instance

a = Settings()
b = Settings()
print(a is b)  # True`,
  },
  {
    id: 'factory-method',
    name: 'Factory Method',
    category: 'Creational',
    oneLiner: 'Lets a helper method decide which specific object to create.',
    summary:
      'Instead of calling constructors directly everywhere, you ask a factory function for what you need by name or type. Adding a new type later only changes the factory.',
    analogy:
      'You tell a barista "make me a latte" instead of operating the espresso machine yourself.',
    whenToUse: [
      'Creating different versions of an object based on user input or settings',
      'Keeping object setup code in one easy-to-find place',
    ],
    whenNotToUse:
      'Skip it if you only ever create one simple type of object that never changes.',
    exampleLanguage: 'JavaScript',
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
alert.send("Welcome!");`,
  },
  {
    id: 'abstract-factory',
    name: 'Abstract Factory',
    category: 'Creational',
    oneLiner: 'Creates matching families of related objects together.',
    summary:
      'When you need several objects that must match each other—like a button and checkbox for the same theme—an Abstract Factory builds the whole matching set.',
    analogy:
      'Buying a matching bedroom furniture set from one store so the bed, dresser, and nightstand share the same wood and style.',
    whenToUse: [
      'Supporting multiple visual themes (Light vs. Dark) or operating systems',
      'Guaranteeing related objects always fit together',
    ],
    whenNotToUse:
      'Overkill when you only have one or two objects with no matching sets.',
    exampleLanguage: 'JavaScript',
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
}`,
  },
  {
    id: 'builder',
    name: 'Builder',
    category: 'Creational',
    oneLiner: 'Builds a complex object step by step in readable order.',
    summary:
      'When a constructor needs ten arguments and half are optional, Builder lets you set only the parts you care about using clear, chained methods.',
    analogy:
      'Ordering a custom sandwich: pick bread, add cheese, skip onions, toast it, and wrap it up.',
    whenToUse: [
      'Creating objects with many optional settings',
      'Avoiding confusing constructors like new User(a, b, null, null, true)',
    ],
    whenNotToUse:
      'Unnecessary for small objects with only two or three required fields.',
    exampleLanguage: 'JavaScript',
    exampleCode: `class QueryBuilder {
  constructor() { this.parts = {}; }
  from(table) { this.parts.table = table; return this; }
  where(filter) { this.parts.filter = filter; return this; }
  limit(n) { this.parts.limit = n; return this; }
  build() { return this.parts; }
}

const query = new QueryBuilder().from("users").limit(10).build();`,
  },
  {
    id: 'prototype',
    name: 'Prototype',
    category: 'Creational',
    oneLiner: 'Makes new objects by cloning an existing template.',
    summary:
      'Instead of building an expensive or complicated object from scratch every time, you keep one ready copy and duplicate it whenever you need another.',
    analogy:
      'Photocopying a blank worksheet instead of retyping the whole page for every student.',
    whenToUse: [
      'Duplicating objects that are slow or tricky to configure from scratch',
      'Spawning similar game items or document templates',
    ],
    whenNotToUse:
      'Be careful when objects hold nested links to files or network sockets that cannot be copied safely.',
    exampleLanguage: 'Python',
    exampleCode: `import copy

base_enemy = {"hp": 100, "speed": 5, "items": ["shield"]}
goblin = copy.deepcopy(base_enemy)
goblin["speed"] = 8`,
  },

  // STRUCTURAL (7)
  {
    id: 'adapter',
    name: 'Adapter',
    category: 'Structural',
    oneLiner: 'Translates one class interface so another class can use it.',
    summary:
      'When two pieces of code do the right job but have mismatched method names or data shapes, an Adapter sits in the middle and translates between them.',
    analogy:
      'A travel power plug adapter lets your laptop charger fit into a wall socket in another country.',
    whenToUse: [
      'Connecting your app to a third-party library with a different format',
      'Reusing older code without rewriting it',
    ],
    whenNotToUse:
      'Do not add an adapter if you control both sides and can simply rename the method directly.',
    exampleLanguage: 'JavaScript',
    exampleCode: `// Old API uses sendText(to, body)
const oldSms = { sendText: (to, body) => console.log(to, body) };

// Adapter matches our app's notify(msg) shape
const smsAdapter = {
  notify: (msg) => oldSms.sendText(msg.phone, msg.text),
};`,
  },
  {
    id: 'bridge',
    name: 'Bridge',
    category: 'Structural',
    oneLiner: 'Splits a big concept into two independent parts that can grow separately.',
    summary:
      'Instead of creating a huge grid of subclasses like RedCircle, BlueCircle, RedSquare, and BlueSquare, you connect a Shape to a Color object.',
    analogy:
      'A TV remote (the controls) works with different TVs (the devices) so you can upgrade either one independently.',
    whenToUse: [
      'Avoiding an explosion of subclasses when two traits vary independently',
      'Swapping low-level drivers without changing high-level features',
    ],
    whenNotToUse:
      'Skip it when your class only varies in one simple way.',
    exampleLanguage: 'Python',
    exampleCode: `class Shape:
    def __init__(self, color):
        self.color = color

class Circle(Shape):
    def describe(self):
        return f"{self.color.name} circle"`,
  },
  {
    id: 'composite',
    name: 'Composite',
    category: 'Structural',
    oneLiner: 'Treats single items and groups of items the same way.',
    summary:
      'Helpful for tree-like data where a container can hold both single items and smaller containers, letting you call one method on the whole tree.',
    analogy:
      'A folder on your computer can hold files or more folders, and "check size" works on both.',
    whenToUse: [
      'Working with file systems, menus, or nested UI components',
      'Applying an action to a single item or a nested group identically',
    ],
    whenNotToUse:
      'Avoid forcing unrelated items into a tree structure if your data is flat.',
    exampleLanguage: 'JavaScript',
    exampleCode: `const file = (size) => ({ getSize: () => size });
const folder = (items) => ({
  getSize: () => items.reduce((sum, item) => sum + item.getSize(), 0),
});

const root = folder([file(10), folder([file(20), file(5)])]);
console.log(root.getSize()); // 35`,
  },
  {
    id: 'decorator',
    name: 'Decorator',
    category: 'Structural',
    oneLiner: 'Wraps an object to stack extra features on top without changing it.',
    summary:
      'Instead of making a dozen subclasses for every combination of options, you wrap the base object in layers that each add one small behavior.',
    analogy:
      'Putting on a sweater, then a raincoat, when the weather gets cold and wet—you stay the same person underneath.',
    whenToUse: [
      'Adding optional logging, caching, or formatting around an existing service',
      'Combining features in flexible orders at runtime',
    ],
    whenNotToUse:
      'Avoid stacking too many layers if the order becomes hard for teammates to trace.',
    exampleLanguage: 'JavaScript',
    exampleCode: `function coffee() { return 3; }
function withMilk(fn) { return () => fn() + 1; }
function withVanilla(fn) { return () => fn() + 0.5; }

const order = withVanilla(withMilk(coffee));
console.log(order()); // 4.5`,
  },
  {
    id: 'facade',
    name: 'Facade',
    category: 'Structural',
    oneLiner: 'Gives a simple front door to a complicated set of steps.',
    summary:
      'A Facade wraps several confusing subsystems behind one clean helper method so callers do not have to remember every detail.',
    analogy:
      'Pressing "Start" on a microwave hides the timer, fan, light, and power controller inside.',
    whenToUse: [
      'Simplifying a messy multi-step library or checkout flow',
      'Giving beginners or outside teams a friendly public API',
    ],
    whenNotToUse:
      'Do not turn a Facade into a giant object that does everything in your entire app.',
    exampleLanguage: 'Python',
    exampleCode: `class CheckoutFacade:
    def complete_order(self, cart, card):
        inventory.reserve(cart)
        payment.charge(card, cart.total)
        mailer.send_receipt(cart.email)`,
  },
  {
    id: 'flyweight',
    name: 'Flyweight',
    category: 'Structural',
    oneLiner: 'Saves memory by sharing common data across many similar objects.',
    summary:
      'When an app needs thousands of similar objects, Flyweight stores the repeated parts once and passes only the unique bits (like position) each time.',
    analogy:
      'A book prints the letter "A" thousands of times using one font outline instead of drawing a unique picture every time.',
    whenToUse: [
      'Rendering thousands of particles, trees, or icons efficiently',
      'When memory usage is actually slowing your program down',
    ],
    whenNotToUse:
      'Do not add it early if memory is not a problem—it adds extra bookkeeping.',
    exampleLanguage: 'JavaScript',
    exampleCode: `const sharedStyles = new Map();
function getTreeType(kind) {
  if (!sharedStyles.has(kind)) {
    sharedStyles.set(kind, { kind, texture: "heavy-image-data" });
  }
  return sharedStyles.get(kind);
}`,
  },
  {
    id: 'proxy',
    name: 'Proxy',
    category: 'Structural',
    oneLiner: 'Acts as a stand-in to control access, caching, or lazy loading.',
    summary:
      'A Proxy looks just like the real object, so callers use it normally—while the Proxy checks permissions, caches results, or delays expensive work.',
    analogy:
      'A reception desk greets visitors, checks their badge, and decides when to let them into the office.',
    whenToUse: [
      'Adding permission checks or caching without editing the core class',
      'Loading heavy files only when they are actually needed',
    ],
    whenNotToUse:
      'Skip it if direct access is already safe and fast.',
    exampleLanguage: 'JavaScript',
    exampleCode: `function withCache(fetchUser) {
  const cache = new Map();
  return (id) => {
    if (!cache.has(id)) cache.set(id, fetchUser(id));
    return cache.get(id);
  };
}`,
  },

  // BEHAVIORAL (11)
  {
    id: 'chain-of-responsibility',
    name: 'Chain of Responsibility',
    category: 'Behavioral',
    oneLiner: 'Passes a request along a line of handlers until one takes it.',
    summary:
      'Each step either handles the request or passes it to the next step in the chain. You can reorder or add steps easily without big if/else blocks.',
    analogy:
      'Calling customer support: the automated menu hands you to a helper, who can escalate you to a manager if needed.',
    whenToUse: [
      'Middleware pipelines (auth, logging, rate limits)',
      'Approval workflows with multiple levels',
    ],
    whenNotToUse:
      'Be sure to have a clear final fallback so requests do not vanish unhandled.',
    exampleLanguage: 'JavaScript',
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
}`,
  },
  {
    id: 'command',
    name: 'Command',
    category: 'Behavioral',
    oneLiner: 'Turns an action into a standalone object you can queue or undo.',
    summary:
      'Wrapping an action like "delete line" or "turn on light" inside an object lets you store a history list, replay tasks, or add undo/redo easily.',
    analogy:
      'A restaurant order slip written on paper—it waits on the counter, can be passed to the chef, or canceled before cooking.',
    whenToUse: [
      'Building undo and redo features in an editor',
      'Queuing background jobs or scheduling actions',
    ],
    whenNotToUse:
      'Overkill if you just need a simple direct function call.',
    exampleLanguage: 'Python',
    exampleCode: `class AddTextCommand:
    def __init__(self, doc, text):
        self.doc = doc
        self.text = text
    def execute(self):
        self.doc.append(self.text)
    def undo(self):
        self.doc.pop()`,
  },
  {
    id: 'interpreter',
    name: 'Interpreter',
    category: 'Behavioral',
    oneLiner: 'Defines simple rules to read and run a tiny custom language.',
    summary:
      'Turns text expressions (like simple search filters or math formulas) into small rule objects that can evaluate themselves.',
    analogy:
      'Reading sheet music: each symbol stands for a clear rule that tells the musician what note to play.',
    whenToUse: [
      'Small search filters, math rules, or simple query syntax',
    ],
    whenNotToUse:
      'Use a real parser library if your language gets complex—Interpreter gets hard to maintain quickly.',
    exampleLanguage: 'JavaScript',
    exampleCode: `const equals = (key, value) => (item) => item[key] === value;
const and = (a, b) => (item) => a(item) && b(item);

const rule = and(equals("role", "student"), equals("active", true));`,
  },
  {
    id: 'iterator',
    name: 'Iterator',
    category: 'Behavioral',
    oneLiner: 'Lets you loop through items one by one without exposing how they are stored.',
    summary:
      'Whether data lives in an array, tree, or database page, an Iterator gives you a simple next() method so looping code stays clean and uniform.',
    analogy:
      'Flipping through a photo album one page at a time without needing to know how the binding was glued.',
    whenToUse: [
      'Looping over custom collections, trees, or paginated API results',
      'Hiding internal array or map structures from outside code',
    ],
    whenNotToUse:
      'Most modern languages already give you built-in iterators for standard lists.',
    exampleLanguage: 'Python',
    exampleCode: `def count_up_to(n):
    current = 1
    while current <= n:
        yield current
        current += 1

for num in count_up_to(3):
    print(num)`,
  },
  {
    id: 'mediator',
    name: 'Mediator',
    category: 'Behavioral',
    oneLiner: 'Moves tangled object-to-object chatter into one central coordinator.',
    summary:
      'Instead of every component holding references to every other component, they all talk to one Mediator that decides who gets notified.',
    analogy:
      'An air traffic control tower coordinates planes so pilots do not have to radio every other plane directly.',
    whenToUse: [
      'Chat rooms, group notifications, or complex forms where inputs affect each other',
    ],
    whenNotToUse:
      'Watch out so the mediator does not grow into a massive tangled class itself.',
    exampleLanguage: 'JavaScript',
    exampleCode: `class ChatRoom {
  constructor() { this.users = []; }
  join(user) { this.users.push(user); }
  broadcast(from, text) {
    this.users
      .filter((u) => u !== from)
      .forEach((u) => u.receive(from.name, text));
  }
}`,
  },
  {
    id: 'memento',
    name: 'Memento',
    category: 'Behavioral',
    oneLiner: 'Saves and restores snapshots of an object without exposing its insides.',
    summary:
      'Lets an object hand out a sealed save-state package so you can jump back to an earlier version whenever you want.',
    analogy:
      'Video game checkpoints let you reload right before a tricky boss fight.',
    whenToUse: [
      'Checkpoints, drafts, or simple undo snapshots',
    ],
    whenNotToUse:
      'Can use a lot of memory if you save huge objects on every tiny keystroke.',
    exampleLanguage: 'JavaScript',
    exampleCode: `class Note {
  constructor(text = "") { this.text = text; }
  save() { return { text: this.text }; }
  restore(snapshot) { this.text = snapshot.text; }
}`,
  },
  {
    id: 'observer',
    name: 'Observer',
    category: 'Behavioral',
    oneLiner: 'Automatically notifies subscribers whenever something changes.',
    summary:
      'A subject keeps a list of listeners. When its state updates, it sends an alert to everyone subscribed—no constant checking required.',
    analogy:
      'Subscribing to a YouTube channel: whenever a new video drops, every subscriber gets a notification automatically.',
    whenToUse: [
      'UI updates when data changes',
      'Email alerts, stock tickers, and event listeners',
    ],
    whenNotToUse:
      'Remember to unsubscribe old listeners so they do not stay stuck in memory.',
    exampleLanguage: 'Python',
    exampleCode: `class NewsFeed:
    def __init__(self):
        self.subscribers = []
    def subscribe(self, fn):
        self.subscribers.append(fn)
    def publish(self, story):
        for fn in self.subscribers:
            fn(story)`,
  },
  {
    id: 'state',
    name: 'State',
    category: 'Behavioral',
    oneLiner: 'Changes an object’s behavior based on its current mode or state.',
    summary:
      'Instead of giant if/else checks on a status string, each state (like Draft, Review, Published) lives in its own small class with its own rules.',
    analogy:
      'A smartphone screen behaves differently when it is locked, unlocked, or in airplane mode.',
    whenToUse: [
      'Objects with clear modes like orders (Pending, Paid, Shipped) or media players',
    ],
    whenNotToUse:
      'Keep it simple with a plain if statement when there are only two trivial states.',
    exampleLanguage: 'JavaScript',
    exampleCode: `const states = {
  idle: { press: () => "playing" },
  playing: { press: () => "paused" },
  paused: { press: () => "playing" },
};
let mode = "idle";
mode = states[mode].press(); // "playing"`,
  },
  {
    id: 'strategy',
    name: 'Strategy',
    category: 'Behavioral',
    oneLiner: 'Lets you swap algorithms or rules easily at runtime.',
    summary:
      'Puts different ways to do the same task—like sorting or calculating shipping—into interchangeable functions or classes with the same signature.',
    analogy:
      'Choosing driving, biking, or walking in a maps app: the destination is the same, only the route strategy changes.',
    whenToUse: [
      'Multiple payment methods, discount rules, or sorting options',
      'Cleaning up long switch statements that pick a formula',
    ],
    whenNotToUse:
      'Do not create strategies if you only have one algorithm that never changes.',
    exampleLanguage: 'Python',
    exampleCode: `def standard_shipping(weight): return weight * 2
def express_shipping(weight): return weight * 5

def calculate_total(weight, strategy):
    return strategy(weight)

print(calculate_total(3, express_shipping))  # 15`,
  },
  {
    id: 'template-method',
    name: 'Template Method',
    category: 'Behavioral',
    oneLiner: 'Sets a fixed recipe skeleton while letting subclasses fill in a few steps.',
    summary:
      'A base class defines the overall order of steps, and child classes customize just the specific step that differs.',
    analogy:
      'Making hot drinks: boil water, brew (tea bag or coffee grounds), pour in cup, add extras.',
    whenToUse: [
      'Reports or data importers that share the exact same sequence of steps',
    ],
    whenNotToUse:
      'Prefer Strategy if you want to swap the entire behavior freely without inheritance.',
    exampleLanguage: 'Python',
    exampleCode: `class Report:
    def generate(self):
        data = self.fetch()
        return self.format(data)
    def fetch(self):
        return ["item1", "item2"]
    def format(self, data):
        raise NotImplementedError()`,
  },
  {
    id: 'visitor',
    name: 'Visitor',
    category: 'Behavioral',
    oneLiner: 'Adds new operations to existing objects without changing their classes.',
    summary:
      'When you have stable data types (like headings, paragraphs, images) and frequently add new tasks (export HTML, export Markdown, word count), Visitor keeps each task grouped together.',
    analogy:
      'An insurance agent visits a house, a factory, and a school—each building stays unchanged while the agent does their custom check.',
    whenToUse: [
      'Working with stable syntax trees or document blocks where operations change often',
    ],
    whenNotToUse:
      'Avoid it if you keep adding new data types, because every visitor must be updated.',
    exampleLanguage: 'JavaScript',
    exampleCode: `const wordCountVisitor = {
  text: (node) => node.value.split(" ").length,
  image: () => 0,
};
const nodes = [{ type: "text", value: "hello world" }, { type: "image" }];
const total = nodes.reduce((n, node) => n + wordCountVisitor[node.type](node), 0);`,
  },
];

export function findPatternById(id: string): DesignPattern | undefined {
  return DESIGN_PATTERNS.find((p) => p.id === id);
}
