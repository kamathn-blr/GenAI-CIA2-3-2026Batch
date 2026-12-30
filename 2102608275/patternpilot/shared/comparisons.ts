import type { PatternCategory, SupportedLanguage } from './patterns';

export interface ComparisonColumn {
  patternId: string;
  name: string;
  category: PatternCategory;
  goal: string;
  whenToPick: string;
  keyClue: string;
  commonTrap: string;
  analogy: string;
  decisionCue: string;
  languageNote: Record<SupportedLanguage, string>;
  code: Record<SupportedLanguage, string>;
}

export interface PatternComparison {
  id: string;
  title: string;
  subtitle: string;
  ruleOfThumb: string;
  codeScenario: string;
  columns: ComparisonColumn[];
}

export const PATTERN_COMPARISONS: PatternComparison[] = [
  {
    id: 'strategy-vs-state',
    title: 'Strategy vs State',
    subtitle: 'Swapping algorithms vs evolving lifecycle behavior',
    ruleOfThumb:
      'Use Strategy when the caller picks how to do a task. Use State when the object itself changes behavior as its internal status evolves.',
    codeScenario: 'Same checkout domain — caller-chosen pricing rules vs self-advancing order status.',
    columns: [
      {
        patternId: 'strategy',
        name: 'Strategy',
        category: 'Behavioral',
        goal: 'Swap interchangeable algorithms cleanly.',
        whenToPick: 'Checkout needs Card, PayPal, or Crypto rules chosen by the user.',
        keyClue: 'Caller passes the strategy in; strategies stay unaware of each other.',
        commonTrap: 'Letting strategies mutate the context status or chain into each other.',
        analogy: 'Picking car, bike, or walk mode in a maps app.',
        decisionCue: 'The caller actively picks which behavior to run.',
        languageNote: {
          Python: 'First-class functions replace small Strategy classes — pass callables directly.',
          Java: 'Use a functional interface (or lambda) so strategies stay concise and type-safe.',
          JavaScript: 'Pass arrow functions or store them in an object map instead of boilerplate classes.',
          'C++': 'Use std::function for runtime swaps or templates for zero-overhead static dispatch.',
        },
        code: {
          Python: `def card_pay(amt: float) -> float:
    return amt * 1.02

def wallet_pay(amt: float) -> float:
    return amt

def checkout(amount: float, strategy) -> float:
    return strategy(amount)  # caller picks

checkout(100, card_pay)    # 102.0
checkout(100, wallet_pay)  # 100`,
          Java: `@FunctionalInterface
interface FeeStrategy {
  double apply(double amount);
}

class Checkout {
  double total(double amt, FeeStrategy strategy) {
    return strategy.apply(amt); // caller picks
  }
}

double card = new Checkout().total(100, a -> a * 1.02);
double wallet = new Checkout().total(100, a -> a);`,
          JavaScript: `const cardPay = (amt) => amt * 1.02;
const walletPay = (amt) => amt;

function checkout(amount, strategy) {
  return strategy(amount); // caller picks
}

checkout(100, cardPay);   // 102
checkout(100, walletPay); // 100`,
          'C++': `#include <functional>

using FeeStrategy = std::function<double(double)>;

double checkout(double amount, const FeeStrategy& strategy) {
  return strategy(amount); // caller picks
}

double card = checkout(100.0, [](double a) { return a * 1.02; });
double wallet = checkout(100.0, [](double a) { return a; });`,
        },
      },
      {
        patternId: 'state',
        name: 'State',
        category: 'Behavioral',
        goal: 'Change behavior automatically per lifecycle stage.',
        whenToPick: 'An order behaves differently across Pending, Paid, Shipped, or Cancelled.',
        keyClue: 'State classes (or the context) handle transitions between lifecycle stages.',
        commonTrap: 'Using State when a single stateless function or switch would do.',
        analogy: 'A traffic light cycling from red to green to yellow.',
        decisionCue: 'The object moves through stages on its own.',
        languageNote: {
          Python: 'Keep each state as a small class with a shared Protocol or ABC interface.',
          Java: 'Use a sealed interface (Java 17+) or state classes so valid transitions stay explicit.',
          JavaScript: 'Simple state classes work cleanly; avoid mutating external objects inside transitions.',
          'C++': 'Store std::unique_ptr<OrderState> and replace it cleanly to avoid dangling pointers.',
        },
        code: {
          Python: `class Shipped:
    def next(self, order): pass
    def label(self): return "Shipped"

class Paid:
    def next(self, order): order.state = Shipped()
    def label(self): return "Ready to ship"

class Pending:
    def next(self, order): order.state = Paid()
    def label(self): return "Awaiting payment"

class Order:
    def __init__(self): self.state = Pending()
    def advance(self): self.state.next(self)`,
          Java: `interface OrderState {
  void next(Order order);
  String label();
}

class Shipped implements OrderState {
  public void next(Order o) {}
  public String label() { return "Shipped"; }
}
class Paid implements OrderState {
  public void next(Order o) { o.setState(new Shipped()); }
  public String label() { return "Ready to ship"; }
}
class Pending implements OrderState {
  public void next(Order o) { o.setState(new Paid()); }
  public String label() { return "Awaiting payment"; }
}
class Order {
  private OrderState state = new Pending();
  void setState(OrderState s) { this.state = s; }
  void advance() { state.next(this); }
}`,
          JavaScript: `class Shipped {
  next() {}
  label() { return 'Shipped'; }
}
class Paid {
  next(order) { order.state = new Shipped(); }
  label() { return 'Ready to ship'; }
}
class Pending {
  next(order) { order.state = new Paid(); }
  label() { return 'Awaiting payment'; }
}
class Order {
  constructor() { this.state = new Pending(); }
  advance() { this.state.next(this); }
}`,
          'C++': `#include <memory>
#include <string>

class Order;
struct OrderState {
  virtual ~OrderState() = default;
  virtual void next(Order& order) = 0;
  virtual std::string label() const = 0;
};

struct Shipped : OrderState {
  void next(Order&) override {}
  std::string label() const override { return "Shipped"; }
};

class Order {
  std::unique_ptr<OrderState> state;
public:
  explicit Order(std::unique_ptr<OrderState> init) : state(std::move(init)) {}
  void setState(std::unique_ptr<OrderState> s) { state = std::move(s); }
  void advance() { state->next(*this); }
};`,
        },
      },
    ],
  },
  {
    id: 'factory-method-vs-abstract-factory',
    title: 'Factory Method vs Abstract Factory',
    subtitle: 'One product type vs a coordinated family',
    ruleOfThumb:
      'Factory Method delegates creation of one product to subclasses. Abstract Factory creates a matched family of related products that belong together.',
    codeScenario: 'Same UI / alert domain — subclassed notifier creator vs a matched widget kit factory.',
    columns: [
      {
        patternId: 'factory-method',
        name: 'Factory Method',
        category: 'Creational',
        goal: 'Let subclasses decide which single product object to instantiate.',
        whenToPick: 'Workflow logic stays the same, while each subclass supplies its own Notifier.',
        keyClue: 'Base creator declares a factory method overridden by subclasses (unlike a plain if/else helper).',
        commonTrap: 'Confusing a single if/else Simple Factory with subclassed Factory Method, or stuffing unrelated objects inside.',
        analogy: 'Ordering a single drink from a coffee shop menu.',
        decisionCue: 'I need subclasses to swap one product type.',
        languageNote: {
          Python: 'Classes are first-class, so storing a class attribute or ABC method both work cleanly.',
          Java: 'Classic textbook fit: abstract creator class with an abstract createNotifier() method.',
          JavaScript: 'Subclasses override createNotifier(), or pass a constructor/creator function directly.',
          'C++': 'Return std::unique_ptr<Notifier> from a pure virtual method to make ownership explicit.',
        },
        code: {
          Python: `from abc import ABC, abstractmethod

class AlertService(ABC):
    @abstractmethod
    def create_notifier(self): ...

    def notify(self, msg: str):
        self.create_notifier().send(msg)

class EmailAlerts(AlertService):
    def create_notifier(self): return EmailNotifier()

class SmsAlerts(AlertService):
    def create_notifier(self): return SmsNotifier()`,
          Java: `abstract class AlertService {
  protected abstract Notifier createNotifier();

  public void notifyUser(String msg) {
    createNotifier().send(msg);
  }
}

class EmailAlerts extends AlertService {
  protected Notifier createNotifier() { return new EmailNotifier(); }
}

class SmsAlerts extends AlertService {
  protected Notifier createNotifier() { return new SmsNotifier(); }
}`,
          JavaScript: `class AlertService {
  createNotifier() {
    throw new Error('Override createNotifier() in subclass');
  }
  notify(msg) {
    this.createNotifier().send(msg);
  }
}

class EmailAlerts extends AlertService {
  createNotifier() { return new EmailNotifier(); }
}

class SmsAlerts extends AlertService {
  createNotifier() { return new SmsNotifier(); }
}`,
          'C++': `#include <memory>
#include <string>

struct Notifier {
  virtual ~Notifier() = default;
  virtual void send(const std::string& msg) = 0;
};

class AlertService {
public:
  virtual ~AlertService() = default;
  virtual std::unique_ptr<Notifier> createNotifier() const = 0;
  void notify(const std::string& msg) const {
    createNotifier()->send(msg);
  }
};`,
        },
      },
      {
        patternId: 'abstract-factory',
        name: 'Abstract Factory',
        category: 'Creational',
        goal: 'Create whole groups of compatible objects together.',
        whenToPick: 'Dark mode must supply matching buttons, modals, and inputs at once.',
        keyClue: 'Multiple create* methods grouped under one theme or platform factory.',
        commonTrap: 'Adding it early when you only have one product family and no variants.',
        analogy: 'Buying a coordinated dining table and matching chairs set.',
        decisionCue: 'Several objects must always match the same theme.',
        languageNote: {
          Python: 'Use typing.Protocol or ABC so light/dark factories share the same contract cleanly.',
          Java: 'Idiomatic interface with one method per product type in the family.',
          JavaScript: 'Plain object literals with matching create* methods often beat extra class hierarchies.',
          'C++': 'Return std::unique_ptr for each product; watch out when adding new product types later.',
        },
        code: {
          Python: `class DarkUiFactory:
    def create_button(self): return DarkButton()
    def create_modal(self): return DarkModal()

def render_dialog(factory):
    modal = factory.create_modal()
    btn = factory.create_button()  # guaranteed match
    return modal, btn`,
          Java: `interface UiFactory {
  Button createButton();
  Modal createModal();
}

class DarkUiFactory implements UiFactory {
  public Button createButton() { return new DarkButton(); }
  public Modal createModal() { return new DarkModal(); }
}`,
          JavaScript: `class DarkUiFactory {
  createButton() { return new DarkButton(); }
  createModal() { return new DarkModal(); }
}

function renderDialog(factory) {
  const modal = factory.createModal();
  const btn = factory.createButton(); // guaranteed match
  return { modal, btn };
}`,
          'C++': `#include <memory>

struct UiFactory {
  virtual ~UiFactory() = default;
  virtual std::unique_ptr<Button> createButton() const = 0;
  virtual std::unique_ptr<Modal> createModal() const = 0;
};

struct DarkUiFactory : UiFactory {
  std::unique_ptr<Button> createButton() const override {
    return std::make_unique<DarkButton>();
  }
  std::unique_ptr<Modal> createModal() const override {
    return std::make_unique<DarkModal>();
  }
};`,
        },
      },
    ],
  },
  {
    id: 'adapter-decorator-facade',
    title: 'Adapter vs Decorator vs Facade',
    subtitle: 'Translating, layering, or simplifying existing code',
    ruleOfThumb:
      'Adapter translates an interface, Decorator stacks extra behavior on the same interface, and Facade hides a complex subsystem behind one simple API.',
    codeScenario: 'Same messaging domain — translating a legacy SDK, adding logging layers, or hiding onboarding steps.',
    columns: [
      {
        patternId: 'adapter',
        name: 'Adapter',
        category: 'Structural',
        goal: 'Make two incompatible interfaces work together.',
        whenToPick: 'A third-party SDK expects XML or different method names than your app.',
        keyClue: 'Outer interface differs from the wrapped object’s interface.',
        commonTrap: 'Adding new business logic instead of strictly translating signatures.',
        analogy: 'A travel power plug converter.',
        decisionCue: 'Two APIs clash on method names or shapes.',
        languageNote: {
          Python: 'Wrap the legacy object and expose the expected methods via duck typing.',
          Java: 'Implement your target interface while holding a private field for the legacy class.',
          JavaScript: 'Object adapter functions keep glue code lightweight and easy to mock.',
          'C++': 'Prefer object composition (member reference/pointer) over private multiple inheritance.',
        },
        code: {
          Python: `class MailerAdapter:
    def __init__(self, legacy):
        self.legacy = legacy

    def send(self, to: str, body: str):
        payload = {"recipient": to, "text": body}
        return self.legacy.dispatch_legacy(payload)`,
          Java: `interface Mailer {
  void send(String to, String body);
}

class MailerAdapter implements Mailer {
  private final LegacyMailer legacy;
  MailerAdapter(LegacyMailer legacy) { this.legacy = legacy; }

  public void send(String to, String body) {
    legacy.dispatchLegacy(to, body);
  }
}`,
          JavaScript: `class MailerAdapter {
  constructor(legacy) {
    this.legacy = legacy;
  }
  send(to, body) {
    return this.legacy.dispatchLegacy({ recipient: to, text: body });
  }
}`,
          'C++': `#include <string>

struct Mailer {
  virtual ~Mailer() = default;
  virtual void send(const std::string& to, const std::string& body) = 0;
};

class MailerAdapter : public Mailer {
  LegacyMailer& legacy;
public:
  explicit MailerAdapter(LegacyMailer& l) : legacy(l) {}
  void send(const std::string& to, const std::string& body) override {
    legacy.dispatchLegacy(to, body);
  }
};`,
        },
      },
      {
        patternId: 'decorator',
        name: 'Decorator',
        category: 'Structural',
        goal: 'Add optional layers of behavior dynamically at runtime.',
        whenToPick: 'Mix logging, caching, and retries without subclass explosion.',
        keyClue: 'Wrapper implements the exact same interface as the object inside.',
        commonTrap: 'Changing the return type or breaking substitutability with the wrapped object.',
        analogy: 'Adding extra cheese, olives, or jalapeños to a pizza.',
        decisionCue: 'Stack optional behaviors without editing base code.',
        languageNote: {
          Python: 'Built-in @decorator syntax wraps functions; class wrappers implement GoF object Decorator.',
          Java: 'Classic example: java.io streams (BufferedReader wrapping FileReader).',
          JavaScript: 'Higher-order functions wrap functions cleanly; object wrappers match the same methods.',
          'C++': 'Accept std::unique_ptr<Mailer> so layered decorators own and destroy inner layers safely.',
        },
        code: {
          Python: `class LoggingSender:
    def __init__(self, sender):
        self.sender = sender

    def send(self, to: str, body: str):
        print(f"Sending to {to}")
        return self.sender.send(to, body)  # same interface`,
          Java: `class LoggingSender implements Mailer {
  private final Mailer inner;
  LoggingSender(Mailer inner) { this.inner = inner; }

  public void send(String to, String body) {
    System.out.println("Sending to " + to);
    inner.send(to, body); // same interface
  }
}`,
          JavaScript: `function withLogging(sender) {
  return {
    send(to, body) {
      console.log('Sending to', to);
      return sender.send(to, body); // same interface
    },
  };
}`,
          'C++': `#include <iostream>
#include <memory>

class LoggingSender : public Mailer {
  std::unique_ptr<Mailer> inner;
public:
  explicit LoggingSender(std::unique_ptr<Mailer> m) : inner(std::move(m)) {}
  void send(const std::string& to, const std::string& body) override {
    std::cout << "Sending to " << to << '\\n';
    inner->send(to, body); // same interface
  }
};`,
        },
      },
      {
        patternId: 'facade',
        name: 'Facade',
        category: 'Structural',
        goal: 'Simplify a complicated group of classes into one entry point.',
        whenToPick: 'A task must call encoder, storage, DB, and alerts in order.',
        keyClue: 'One simplified entry point orchestrating several internal services.',
        commonTrap: 'Turning the facade into a giant god object that holds all business logic itself.',
        analogy: 'One remote button that turns on TV, soundbar, and console.',
        decisionCue: 'Callers juggle too many internal steps for one task.',
        languageNote: {
          Python: 'Often just a clean module or __init__.py function instead of a wrapper class.',
          Java: 'Keep subsystem classes package-private where possible and expose the Facade publicly.',
          JavaScript: 'An ES module exporting one high-level function acts as a natural Facade.',
          'C++': 'Facades help shield callers from heavy internal header includes and compile times.',
        },
        code: {
          Python: `class WelcomeFacade:
    def __init__(self, db, mail, analytics):
        self.db, self.mail, self.analytics = db, mail, analytics

    def onboard(self, user: dict):
        self.db.save(user)
        self.mail.send(user["email"], "Welcome!")
        self.analytics.track("signup", user["id"])`,
          Java: `class WelcomeFacade {
  private final UserDb db;
  private final Mailer mail;
  private final Analytics analytics;

  WelcomeFacade(UserDb db, Mailer mail, Analytics analytics) {
    this.db = db; this.mail = mail; this.analytics = analytics;
  }

  void onboard(User user) {
    db.save(user);
    mail.send(user.email(), "Welcome!");
    analytics.track("signup", user.id());
  }
}`,
          JavaScript: `class WelcomeFacade {
  constructor(db, mail, analytics) {
    Object.assign(this, { db, mail, analytics });
  }
  onboard(user) {
    this.db.save(user);
    this.mail.send(user.email, 'Welcome!');
    this.analytics.track('signup', user.id);
  }
}`,
          'C++': `class WelcomeFacade {
  UserDb& db;
  Mailer& mail;
  Analytics& analytics;
public:
  WelcomeFacade(UserDb& d, Mailer& m, Analytics& a)
      : db(d), mail(m), analytics(a) {}
  void onboard(const User& user) {
    db.save(user);
    mail.send(user.email, "Welcome!");
    analytics.track("signup", user.id);
  }
};`,
        },
      },
    ],
  },
  {
    id: 'observer-vs-mediator',
    title: 'Observer vs Mediator',
    subtitle: 'One-to-many broadcasts vs centralized coordination',
    ruleOfThumb:
      'Observer broadcasts one-to-many events from a subject. Mediator centralizes complex two-way conversations between many peers.',
    codeScenario: 'Same app event domain — broadcasting an order event vs coordinating form controls.',
    columns: [
      {
        patternId: 'observer',
        name: 'Observer',
        category: 'Behavioral',
        goal: 'Notify subscribed listeners whenever data or state changes.',
        whenToPick: 'Email, SMS, and push services should react when an order ships.',
        keyClue: 'Subscribe/unsubscribe list with one-way broadcast notifications.',
        commonTrap: 'Forgetting to unsubscribe listeners, causing memory leaks or double runs.',
        analogy: 'YouTube channel notifications sent to subscribers.',
        decisionCue: 'One event should fan out to many listeners.',
        languageNote: {
          Python: 'Simple list/set of callbacks works; weakref avoids accidental memory leaks.',
          Java: 'Prefer listener interfaces or Flow/reactive streams over deprecated java.util.Observer.',
          JavaScript: 'EventTarget / EventEmitter are built in — always return an unsubscribe cleanup.',
          'C++': 'Avoid raw observer pointers that can dangle; use weak_ptr or explicit unregister tokens.',
        },
        code: {
          Python: `class EventBus:
    def __init__(self): self.listeners = set()
    def subscribe(self, fn):
        self.listeners.add(fn)
        return lambda: self.listeners.discard(fn)
    def emit(self, data):
        for fn in list(self.listeners):
            fn(data)`,
          Java: `class EventBus<T> {
  private final List<Consumer<T>> listeners = new ArrayList<>();
  void subscribe(Consumer<T> fn) { listeners.add(fn); }
  void unsubscribe(Consumer<T> fn) { listeners.remove(fn); }
  void emit(T data) {
    for (var fn : List.copyOf(listeners)) fn.accept(data);
  }
}`,
          JavaScript: `class EventBus {
  listeners = new Set();
  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn); // unsubscribe
  }
  emit(data) {
    this.listeners.forEach((fn) => fn(data));
  }
}`,
          'C++': `#include <functional>
#include <vector>

template <typename T>
class EventBus {
  std::vector<std::function<void(const T&)>> listeners;
public:
  void subscribe(std::function<void(const T&)> fn) {
    listeners.push_back(std::move(fn));
  }
  void emit(const T& data) const {
    for (const auto& fn : listeners) fn(data);
  }
};`,
        },
      },
      {
        patternId: 'mediator',
        name: 'Mediator',
        category: 'Behavioral',
        goal: 'Stop peers from talking directly to each other in a tangled web.',
        whenToPick: 'Form inputs, buttons, and validators coordinate complex UI rules.',
        keyClue: 'Every participant sends messages to one central hub object.',
        commonTrap: 'Turning the mediator into a bloated god class that knows every tiny detail.',
        analogy: 'An airport air-traffic control tower coordinating planes.',
        decisionCue: 'Many peers have tangled back-and-forth rules.',
        languageNote: {
          Python: 'Keep state updates explicit in one coordinator class rather than scattered callbacks.',
          Java: 'Classic UI controller/dialog role coordinating widgets through a shared interface.',
          JavaScript: 'Parent React components and state stores naturally act as Mediators between siblings.',
          'C++': 'Store non-owning references or weak_ptr to peers to prevent reference cycles.',
        },
        code: {
          Python: `class SignupMediator:
    def __init__(self, submit_btn):
        self.submit_btn = submit_btn

    def notify(self, field: str, state: dict):
        if field in ("terms", "email"):
            ok = state["terms"] and "@" in state["email"]
            self.submit_btn.disabled = not ok`,
          Java: `class SignupMediator {
  private final Button submitBtn;
  SignupMediator(Button submitBtn) { this.submitBtn = submitBtn; }

  void notify(String field, boolean terms, String email) {
    if ("terms".equals(field) || "email".equals(field)) {
      boolean ok = terms && email.contains("@");
      submitBtn.setDisabled(!ok);
    }
  }
}`,
          JavaScript: `class SignupMediator {
  constructor(submitBtn) {
    this.submitBtn = submitBtn;
  }
  notify(field, state) {
    if (field === 'terms' || field === 'email') {
      const ok = state.terms && state.email.includes('@');
      this.submitBtn.disabled = !ok;
    }
  }
}`,
          'C++': `#include <string>

class SignupMediator {
  Button& submitBtn;
public:
  explicit SignupMediator(Button& btn) : submitBtn(btn) {}
  void notify(const std::string& field, bool terms, const std::string& email) {
    if (field == "terms" || field == "email") {
      bool ok = terms && email.find('@') != std::string::npos;
      submitBtn.disabled = !ok;
    }
  }
};`,
        },
      },
    ],
  },
  {
    id: 'builder-vs-prototype',
    title: 'Builder vs Prototype',
    subtitle: 'Step-by-step assembly vs cloning a preset',
    ruleOfThumb:
      'Builder constructs a complex object step by step. Prototype clones an existing pre-configured object to skip expensive setup.',
    codeScenario: 'Same report domain — assembling custom query options vs cloning a saved preset.',
    columns: [
      {
        patternId: 'builder',
        name: 'Builder',
        category: 'Creational',
        goal: 'Assemble an object with many optional parameters cleanly.',
        whenToPick: 'Constructing a Report, HTTP request, or Query with 8+ optional fields.',
        keyClue: 'Chained setter methods ending in .build().',
        commonTrap: 'Writing a verbose Builder class for objects with just 2–3 simple options.',
        analogy: 'Building a custom sandwich step by step at the counter.',
        decisionCue: 'I assemble custom objects from many optional fields.',
        languageNote: {
          Python: 'Keyword args and @dataclass defaults eliminate most Builder boilerplate.',
          Java: 'Very popular because Java lacks named/default parameters (e.g., StringBuilder, HttpRequest).',
          JavaScript: 'An options object ({ title, format }) often replaces Builder except for fluent APIs.',
          'C++': 'Method chaining returning *this works well until C++20 designated initializers suffice.',
        },
        code: {
          Python: `class ReportBuilder:
    def __init__(self): self._opts = {}
    def title(self, t: str): self._opts["title"] = t; return self
    def fmt(self, f: str): self._opts["format"] = f; return self
    def with_charts(self): self._opts["charts"] = True; return self
    def build(self): return dict(self._opts)

rpt = ReportBuilder().title("Q4").fmt("pdf").build()`,
          Java: `class ReportBuilder {
  private String title = "";
  private String format = "pdf";
  private boolean charts = false;

  ReportBuilder title(String t) { this.title = t; return this; }
  ReportBuilder format(String f) { this.format = f; return this; }
  ReportBuilder withCharts() { this.charts = true; return this; }
  Report build() { return new Report(title, format, charts); }
}`,
          JavaScript: `class ReportBuilder {
  opts = {};
  title(t) { this.opts.title = t; return this; }
  format(f) { this.opts.format = f; return this; }
  withCharts() { this.opts.charts = true; return this; }
  build() { return Object.freeze({ ...this.opts }); }
}

const rpt = new ReportBuilder().title('Q4').format('pdf').build();`,
          'C++': `#include <string>

class ReportBuilder {
  std::string title_;
  std::string format_ = "pdf";
  bool charts_ = false;
public:
  ReportBuilder& title(std::string t) { title_ = std::move(t); return *this; }
  ReportBuilder& format(std::string f) { format_ = std::move(f); return *this; }
  ReportBuilder& withCharts() { charts_ = true; return *this; }
  Report build() const { return Report{title_, format_, charts_}; }
};`,
        },
      },
      {
        patternId: 'prototype',
        name: 'Prototype',
        category: 'Creational',
        goal: 'Duplicate an existing configured instance efficiently.',
        whenToPick: 'Spawning enemy templates or document drafts from a preloaded blueprint.',
        keyClue: 'A .clone() method or copy constructor copying current field values.',
        commonTrap: 'Shallow-copying nested arrays or objects so edits leak back to the template.',
        analogy: 'Photocopying a filled-out template form.',
        decisionCue: 'I already have a ready template and need copies.',
        languageNote: {
          Python: 'Use copy.deepcopy() for nested lists/dicts so clones never share mutable state.',
          Java: 'Prefer a copy constructor over Cloneable, which has tricky checked-exception and shallow-copy bugs.',
          JavaScript: 'Use structuredClone() for deep copies; avoid spread ({ ...obj }) on nested data.',
          'C++': 'Implement a virtual clone() returning std::unique_ptr<Base> to avoid object slicing.',
        },
        code: {
          Python: `import copy

class ReportTemplate:
    def __init__(self, config: dict):
        self.config = config

    def clone(self, **overrides):
        copied = copy.deepcopy(self.config)
        copied.update(overrides)
        return ReportTemplate(copied)`,
          Java: `class ReportTemplate {
  private final String format;
  private final List<String> sections;

  ReportTemplate(String format, List<String> sections) {
    this.format = format;
    this.sections = new ArrayList<>(sections);
  }
  // Copy constructor (preferred over Cloneable)
  ReportTemplate copy(String newFormat) {
    return new ReportTemplate(newFormat, this.sections);
  }
}`,
          JavaScript: `class ReportTemplate {
  constructor(config) { this.config = config; }
  clone(overrides = {}) {
    return new ReportTemplate({
      ...structuredClone(this.config),
      ...overrides,
    });
  }
}`,
          'C++': `#include <memory>
#include <vector>

struct Template {
  virtual ~Template() = default;
  virtual std::unique_ptr<Template> clone() const = 0;
};

struct ReportTemplate : Template {
  std::vector<std::string> sections;
  std::unique_ptr<Template> clone() const override {
    return std::make_unique<ReportTemplate>(*this);
  }
};`,
        },
      },
    ],
  },
];

/** Language-specific implementation nuances for all 23 GoF patterns (used by Custom Compare). */
export const PATTERN_LANGUAGE_TIPS: Record<string, Record<SupportedLanguage, string>> = {
  singleton: {
    Python: 'Usually replaced by a module-level instance or __new__ override.',
    Java: 'Use an enum singleton or double-checked locking with volatile.',
    JavaScript: 'ES modules are cached once, giving you a Singleton naturally.',
    'C++': 'Prefer Meyers’ singleton (static local inside a function) — thread-safe since C++11.',
  },
  'factory-method': PATTERN_COMPARISONS[1].columns[0].languageNote,
  'abstract-factory': PATTERN_COMPARISONS[1].columns[1].languageNote,
  builder: PATTERN_COMPARISONS[4].columns[0].languageNote,
  prototype: PATTERN_COMPARISONS[4].columns[1].languageNote,
  adapter: PATTERN_COMPARISONS[2].columns[0].languageNote,
  bridge: {
    Python: 'Hold the implementation object via composition and delegate through duck typing.',
    Java: 'Define an Implementation interface and inject it into the Abstraction constructor.',
    JavaScript: 'Pass the implementation object into the abstraction factory or constructor.',
    'C++': 'Classic Pimpl idiom uses Bridge to hide private headers and stabilize ABI.',
  },
  composite: {
    Python: 'Share a common method name (e.g., render()) on both leaf and container classes.',
    Java: 'Define a Component interface implemented by both Leaf and Composite containers.',
    JavaScript: 'Recursive tree objects with shared methods match DOM nodes naturally.',
    'C++': 'Store children as std::vector<std::unique_ptr<Component>> for clear tree ownership.',
  },
  decorator: PATTERN_COMPARISONS[2].columns[1].languageNote,
  facade: PATTERN_COMPARISONS[2].columns[2].languageNote,
  flyweight: {
    Python: 'sys.intern() and functools.lru_cache handle common shared-value caching.',
    Java: 'String pool and Integer.valueOf() are classic built-in Flyweights.',
    JavaScript: 'Store shared immutable intrinsic state in a Map keyed by descriptor.',
    'C++': 'Share immutable data via const pointers or std::shared_ptr to cut memory usage.',
  },
  proxy: {
    Python: '__getattr__ lets a proxy forward attribute access dynamically.',
    Java: 'Use a matching interface or java.lang.reflect.Proxy for dynamic interception.',
    JavaScript: 'JavaScript has a built-in Proxy object for intercepting get/set/apply traps.',
    'C++': 'Smart pointers (std::unique_ptr / std::shared_ptr) act as resource-owning proxies.',
  },
  'chain-of-responsibility': {
    Python: 'Middleware functions calling next_handler(req) keep chains concise.',
    Java: 'Common in Servlet filters and security interceptor pipelines.',
    JavaScript: 'Express middleware (req, res, next) is the everyday example.',
    'C++': 'Chain handlers via references or std::unique_ptr<Handler> with virtual handle().',
  },
  command: {
    Python: 'Simple commands can be plain callables; use classes when undo() is needed.',
    Java: 'Wrap actions in execute() / undo() interfaces for queues and history stacks.',
    JavaScript: 'Objects with { execute, undo } or closures work cleanly for undo/redo.',
    'C++': 'Store std::unique_ptr<Command> in a queue/history stack; capture copies carefully.',
  },
  interpreter: {
    Python: 'For non-trivial grammars, prefer a parser library over hand-rolled AST classes.',
    Java: 'Represent each grammar rule as a class implementing interpret(Context).',
    JavaScript: 'Small AST evaluator objects work neatly for filters and template expressions.',
    'C++': 'Use virtual evaluate() nodes or std::variant AST nodes with std::visit.',
  },
  iterator: {
    Python: 'Implement __iter__ / __next__ or write a simple yield generator function.',
    Java: 'Implement Iterable<T> so the class works in enhanced for-each loops.',
    JavaScript: 'Implement [Symbol.iterator]() or a generator function* directly.',
    'C++': 'Follow standard begin()/end() iterator conventions to work with STL algorithms.',
  },
  mediator: PATTERN_COMPARISONS[3].columns[1].languageNote,
  memento: {
    Python: 'copy.deepcopy() or immutable dataclasses capture clean snapshots safely.',
    Java: 'Use an immutable record or static inner snapshot class to hide internals.',
    JavaScript: 'structuredClone() captures nested state snapshots without shared references.',
    'C++': 'Store value-type snapshots inside a vector so history stays memory-safe.',
  },
  observer: PATTERN_COMPARISONS[3].columns[0].languageNote,
  state: PATTERN_COMPARISONS[0].columns[1].languageNote,
  strategy: PATTERN_COMPARISONS[0].columns[0].languageNote,
  'template-method': {
    Python: 'ABC base class defines the workflow; subclasses override hook methods.',
    Java: 'Mark the template method final so subclasses customize steps without breaking order.',
    JavaScript: 'Subclasses override step methods, or pass hook callbacks in an options object.',
    'C++': 'Non-Virtual Interface (NVI) idiom: public non-virtual method calling private virtual hooks.',
  },
  visitor: {
    Python: 'Simple single-dispatch or isinstance checks often replace double-dispatch boilerplate.',
    Java: 'Classic accept(Visitor) / visit(Element) double dispatch; Java 21 pattern matching simplifies it.',
    JavaScript: 'Switch on a discriminated node.type field instead of full double dispatch.',
    'C++': 'Use std::variant + std::visit for closed type sets, or virtual accept() for open hierarchies.',
  },
};
