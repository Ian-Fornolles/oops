/**
 * Matrix's quiz on object-oriented programming. The first choice is always the right one; the quiz shuffles
 * them. client/tools/check-quiz.mjs runs every program here with a real JDK.
 */
export interface Question {
  ask: string;
  /** Classes, and then the lines of a main method. A gap to fill in is written ____. */
  types?: string;
  main?: string;
  choices: [string, string, string];
  why: string;
}

export const QUESTIONS: Question[] = [
  {
    ask: "What is the output of this code?",
    types: `class Animal {\n  void speak() { System.out.print("..."); }\n}\nclass Dog extends Animal {\n  void speak() { System.out.print("Woof"); }\n}`,
    main: `Animal a = new Dog();\na.speak();`,
    choices: ["Woof", "...", "...Woof"],
    why: "The object decides, not the variable's type. Dog overrides speak(), so its version runs. That is polymorphism.",
  },
  {
    ask: "What is the output of this code?",
    types: `class Parent {\n  Parent() { System.out.print("P"); }\n}\nclass Child extends Parent {\n  Child() { System.out.print("C"); }\n}`,
    main: `new Child();`,
    choices: ["PC", "CP", "C"],
    why: "A constructor first calls its parent's constructor, even when you do not write super().",
  },
  {
    ask: "What is the output of this code?",
    types: `class Counter {\n  static int count = 0;\n  Counter() { count++; }\n}`,
    main: `new Counter();\nnew Counter();\nnew Counter();\nSystem.out.print(Counter.count);`,
    choices: ["3", "1", "0"],
    why: "A static field belongs to the class, so all objects share one count.",
  },
  {
    ask: "What is the output of this code?",
    types: `class Box {\n  int size = 1;\n}`,
    main: `Box a = new Box();\nBox b = a;\nb.size = 5;\nSystem.out.print(a.size);`,
    choices: ["5", "1", "0"],
    why: "b = a copies the reference, not the object. Both variables point to the same Box.",
  },
  {
    ask: "What is the output of this code?",
    main: `String a = new String("neo");\nString b = new String("neo");\nSystem.out.print((a == b) + " " + a.equals(b));`,
    choices: ["false true", "true true", "true false"],
    why: "== asks whether they are the same object. equals() compares the text.",
  },
  {
    ask: "What is the output of this code?",
    types: `class Printer {\n  void print(int n) { System.out.print("int"); }\n  void print(String s) { System.out.print("text"); }\n}`,
    main: `new Printer().print("7");`,
    choices: ["text", "int", "7"],
    why: "This is overloading: same name, different parameters. \"7\" in quotes is a String.",
  },
  {
    ask: "What is the output of this code?",
    types: `class Agent {\n  String name;\n  Agent(String name) { name = name; }\n}`,
    main: `System.out.print(new Agent("Smith").name);`,
    choices: ["null", "Smith", "name"],
    why: "name = name only sets the parameter to itself. It needs this.name = name to reach the field.",
  },
  {
    ask: "What is the output of this code?",
    types: `class A {\n  public String toString() { return "Trinity"; }\n}`,
    main: `System.out.print(new A());`,
    choices: ["Trinity", "A", "A@1b6d3586"],
    why: "Printing an object calls its toString(), and this class has its own.",
  },
  {
    ask: "What is the output of this code?",
    types: `class Shape {\n  double area() { return 0; }\n}\nclass Square extends Shape {\n  double side = 3;\n  double area() { return side * side; }\n}`,
    main: `Shape[] shapes = { new Shape(), new Square() };\ndouble sum = 0;\nfor (Shape s : shapes) sum += s.area();\nSystem.out.print(sum);`,
    choices: ["9.0", "0.0", "3.0"],
    why: "Each object answers area() in its own way: 0 from Shape and 9 from Square.",
  },
  {
    ask: "What is the output of this code?",
    types: `class Base {\n  String id = "base";\n}\nclass Sub extends Base {\n  String id = "sub";\n}`,
    main: `Base b = new Sub();\nSystem.out.print(b.id);`,
    choices: ["base", "sub", "null"],
    why: "Only methods are overridden. A field is picked by the variable's type, which is Base.",
  },
  {
    ask: "What is missing from this code?",
    types: `class Vehicle { }\nclass Car ____ Vehicle { }`,
    choices: ["extends", "implements", "inherits"],
    why: "A class extends another class. implements is for interfaces, and inherits is not a Java word.",
  },
  {
    ask: "What is missing from this code?",
    types: `interface Flyable {\n  void fly();\n}\nclass Ship ____ Flyable {\n  public void fly() { }\n}`,
    choices: ["implements", "extends", "imports"],
    why: "A class implements an interface and promises to have all its methods.",
  },
  {
    ask: "Complete the program, so that a Wizard sets its name through Player.",
    types: `class Player {\n  String name;\n  Player(String name) { this.name = name; }\n}\nclass Wizard extends Player {\n  Wizard(String name) {\n    ____;\n  }\n}`,
    choices: ["super(name)", "Player(name)", "this(name)"],
    why: "super(...) calls the parent's constructor. this(name) would make the constructor call itself.",
  },
  {
    ask: "Complete the program. Only Account itself may touch balance.",
    types: `class Account {\n  ____ double balance;\n  void deposit(double amount) {\n    if (amount > 0) balance += amount;\n  }\n}`,
    choices: ["private", "public", "protected"],
    why: "private keeps a field inside its class, so every change goes through methods that can check it. That is encapsulation.",
  },
  {
    ask: "What is missing from this code?",
    types: `____ class Shape {\n  abstract double area();\n}`,
    choices: ["abstract", "final", "static"],
    why: "A class with an abstract method must be abstract itself. Nobody can create a plain Shape.",
  },
  {
    ask: "Complete the program, so that it creates a Robot.",
    types: `class Robot { }`,
    main: `Robot r = ____;`,
    choices: ["new Robot()", "Robot()", "create Robot()"],
    why: "new makes the object and runs its constructor.",
  },
  {
    ask: "Complete the getter.",
    types: `class Student {\n  private int grade = 90;\n  public ____ getGrade() { return grade; }\n}`,
    choices: ["int", "void", "String"],
    why: "The return type must match what is returned. grade is an int.",
  },
  {
    ask: "Why does this code not compile?",
    types: `class Safe {\n  private int code = 42;\n}`,
    main: `Safe s = new Safe();\nSystem.out.print(s.code);`,
    choices: ["code is private", "Safe has no constructor", "code should be static"],
    why: "Other classes cannot see private fields. Java adds an empty constructor by itself.",
  },
  {
    ask: "Why does this code not compile?",
    types: `final class Oracle { }\nclass Seer extends Oracle { }`,
    choices: ["Oracle is final", "Oracle is empty", "Seer needs a constructor"],
    why: "Nothing can extend a final class.",
  },
  {
    ask: "Which word describes hiding a class's data behind methods?",
    choices: ["Encapsulation", "Inheritance", "Polymorphism"],
    why: "Encapsulation keeps fields private and lets methods decide what may happen to them.",
  },
  {
    ask: "What is a class?",
    choices: ["A blueprint for making objects", "One particular object", "A folder of methods that always run"],
    why: "The class describes fields and methods. Each object made from it has its own values.",
  },
  {
    ask: "How many classes can a Java class extend directly?",
    choices: ["One", "Two", "As many as you like"],
    why: "Only one parent class, but it can implement many interfaces.",
  },
  {
    ask: "What does @Override do?",
    choices: ["Lets the compiler check that you really replace a parent's method", "Makes the method run faster", "Hides the parent class"],
    why: "With a typo in the method's name, @Override gives an error instead of quietly making a new method.",
  },
  {
    ask: "What is the output of this code?",
    types: `interface Greeter {\n  default String hi() { return "Hi"; }\n}\nclass Neo implements Greeter { }`,
    main: `System.out.print(new Neo().hi());`,
    choices: ["Hi", "null", "Nothing: it does not compile"],
    why: "A default method in an interface comes with a body, so classes get it for free.",
  },
];
