import type { SupportedLanguage } from './patterns';

export interface SampleExample {
  id: string;
  label: string;
  recommendedTab: 'identify' | 'antipatterns';
  language: SupportedLanguage;
  code: string;
  hint: string;
}

export const SAMPLE_EXAMPLES: SampleExample[] = [
  {
    id: 'singleton-py',
    label: 'Singleton (Python)',
    recommendedTab: 'identify',
    language: 'Python',
    hint: 'A class that ensures only one database connection ever exists.',
    code: `class DatabaseConnection:
    _instance = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
            cls._instance.connected = False
        return cls._instance

    def connect(self):
        if not self.connected:
            self.connected = True
            print("Connected to database")

db1 = DatabaseConnection()
db2 = DatabaseConnection()
print(db1 is db2)  # Always True`,
  },
  {
    id: 'observer-js',
    label: 'Observer (JavaScript)',
    recommendedTab: 'identify',
    language: 'JavaScript',
    hint: 'A store that alerts subscribers whenever the price changes.',
    code: `class PriceTracker {
  constructor() {
    this.subscribers = [];
    this.price = 100;
  }

  subscribe(listener) {
    this.subscribers.push(listener);
  }

  unsubscribe(listener) {
    this.subscribers = this.subscribers.filter((fn) => fn !== listener);
  }

  setPrice(newPrice) {
    this.price = newPrice;
    for (const listener of this.subscribers) {
      listener(this.price);
    }
  }
}

const tracker = new PriceTracker();
tracker.subscribe((p) => console.log("Email alert: $" + p));
tracker.subscribe((p) => console.log("Push alert: $" + p));
tracker.setPrice(79);`,
  },
  {
    id: 'factory-java',
    label: 'Factory (Java)',
    recommendedTab: 'identify',
    language: 'Java',
    hint: 'A helper class that picks which payment processor to create.',
    code: `interface PaymentProcessor {
    void pay(double amount);
}

class CardProcessor implements PaymentProcessor {
    public void pay(double amount) {
        System.out.println("Paid $" + amount + " by card");
    }
}

class PayPalProcessor implements PaymentProcessor {
    public void pay(double amount) {
        System.out.println("Paid $" + amount + " via PayPal");
    }
}

class PaymentFactory {
    public static PaymentProcessor create(String method) {
        if ("card".equalsIgnoreCase(method)) {
            return new CardProcessor();
        } else if ("paypal".equalsIgnoreCase(method)) {
            return new PayPalProcessor();
        }
        throw new IllegalArgumentException("Unknown method: " + method);
    }
}`,
  },
  {
    id: 'messy-js',
    label: 'Messy code (JavaScript)',
    recommendedTab: 'antipatterns',
    language: 'JavaScript',
    hint: 'One huge function mixing validation, discounts, tax, email, and database writes.',
    code: `var globalOrders = [];
var tax = 0.08;

function processOrder(u, p, qty, type, code, sendEmail, saveDb) {
  if (u != null && u != "") {
    if (p != null) {
      if (qty > 0) {
        var total = p.price * qty;
        if (type == "vip") {
          total = total * 0.8;
        } else if (type == "student") {
          total = total * 0.85;
        } else if (type == "staff") {
          total = total * 0.5;
        } else if (type == "partner") {
          total = total * 0.7;
        }
        if (code == "SAVE10") {
          total = total - 10;
        } else if (code == "SAVE20") {
          total = total - 20;
        }
        total = total + total * tax;
        if (total < 0) total = 0;
        if (saveDb == true) {
          globalOrders.push({ user: u, total: total });
        }
        if (sendEmail == true) {
          console.log("Sending email to " + u + " total=" + total);
        }
        return total;
      } else {
        return -1;
      }
    }
  }
  return 0;
}`,
  },
];
