using System;
using System.Collections.Generic;
using System.IO;

class Program {
    static void Main() {
        string text = File.ReadAllText(@"C:\Users\USER\Desktop\Wave Care\app.js");
        Stack<int> stack = new Stack<int>();
        for (int i = 0; i < text.Length; i++) {
            if (text[i] == '(') {
                stack.Push(i);
            } else if (text[i] == ')') {
                if (stack.Count > 0) stack.Pop();
                else Console.WriteLine("Unmatched ) at " + i);
            }
        }
        foreach (int i in stack) {
            int start = Math.Max(0, i - 20);
            int len = Math.Min(text.Length - start, 40);
            Console.WriteLine("Unmatched ( at " + i + ": " + text.Substring(start, len).Replace("\n", " ").Replace("\r", " "));
        }
    }
}
