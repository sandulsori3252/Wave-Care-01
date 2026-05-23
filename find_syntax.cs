using System;
using System.IO;
using System.Collections.Generic;

class Program {
    static void Main() {
        string text = File.ReadAllText(@"C:\Users\USER\Desktop\Wave Care\app.js");
        Stack<string> stack = new Stack<string>();
        bool inStr = false;
        char strChar = '\0';
        bool inLineComment = false;
        bool inBlockComment = false;
        int line = 1;

        for (int i = 0; i < text.Length; i++) {
            char c = text[i];
            if (c == '\n') {
                line++;
                inLineComment = false;
                if (!inStr || strChar == '`') continue; // template literals can span lines
                // string didn't close?
            }
            if (inLineComment) continue;
            if (inBlockComment) {
                if (c == '*' && i + 1 < text.Length && text[i+1] == '/') {
                    inBlockComment = false;
                    i++;
                }
                continue;
            }
            if (inStr) {
                if (c == '\\') { i++; continue; }
                if (c == strChar) inStr = false;
                continue;
            }
            if (c == '/' && i + 1 < text.Length) {
                if (text[i+1] == '/') { inLineComment = true; i++; continue; }
                if (text[i+1] == '*') { inBlockComment = true; i++; continue; }
            }
            if (c == '\'' || c == '"' || c == '`') {
                inStr = true;
                strChar = c;
                continue;
            }

            if (c == '(' || c == '{' || c == '[') {
                stack.Push(c.ToString() + " at line " + line);
            }
            else if (c == ')' || c == '}' || c == ']') {
                if (stack.Count == 0) {
                    Console.WriteLine("Unmatched " + c + " at line " + line);
                } else {
                    string top = stack.Pop();
                    char expected = top[0] == '(' ? ')' : top[0] == '{' ? '}' : ']';
                    if (c != expected) {
                        Console.WriteLine("Mismatch at line " + line + ": found " + c + ", expected " + expected + " (to match " + top + ")");
                    }
                }
            }
        }
        foreach(var s in stack) {
            Console.WriteLine("Unclosed: " + s);
        }
    }
}
