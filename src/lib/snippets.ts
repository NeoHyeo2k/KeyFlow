import type { Msg } from './i18n'

export interface Topic {
  name: Msg
  title: Msg
  code: string
  /** Lines that can be blanked (0-based): their indentation must follow automatically from the previous line */
  fill: { line: number; hint: Msg; alt?: string[] }[]
  /** Bracket contents that can be blanked: [line, text inside the brackets] */
  hop: [number, string][]
  rename: [string, string]
  /** Wrong variable at the end of a line: [line, wrong text] */
  wrong: [number, string][]
}

export const TOPICS: Topic[] = [
  {
    name: 'Arrays', title: '53. Maximum Subarray',
    code: `def maxSubArray(nums):
    best = nums[0]
    cur = 0
    for num in nums:
        cur = max(cur + num, num)
        best = max(best, cur)
    return best`,
    fill: [{ line: 5, hint: 'update best with cur', alt: ['        best = max(cur, best)'] }, { line: 2, hint: 'initialize cur to 0' }],
    hop: [[4, 'cur + num, num'], [5, 'best, cur']], rename: ['cur', 'total'], wrong: [[6, 'cur'], [2, '1']],
  },
  {
    name: 'Hash map', title: '1. Two Sum',
    code: `def twoSum(nums, target):
    seen = {}
    for i, num in enumerate(nums):
        need = target - num
        if need in seen:
            return [seen[need], i]
        seen[num] = i
    return []`,
    fill: [{ line: 3, hint: 'compute need, the number still required' }, { line: 1, hint: 'create an empty hash map seen' }],
    hop: [[5, 'seen[need], i'], [2, 'nums']], rename: ['need', 'rest'], wrong: [[6, 'num'], [3, 'i']],
  },
  {
    name: 'Two pointers', title: '11. Container With Most Water',
    code: `def maxArea(height):
    left = 0
    right = len(height) - 1
    res = 0
    while left < right:
        h = min(height[left], height[right])
        res = max(res, h * (right - left))
        if height[left] < height[right]:
            left += 1
        else:
            right -= 1
    return res`,
    fill: [{ line: 2, hint: 'point right at the last element' }, { line: 5, hint: 'set h to the smaller of the two heights', alt: ['        h = min(height[right], height[left])'] }, { line: 10, hint: 'move the right pointer one step left' }],
    hop: [[5, 'height[left], height[right]'], [6, 'res, h * (right - left)']], rename: ['res', 'best'], wrong: [[11, 'left'], [1, '1']],
  },
  {
    name: 'Sliding window', title: '3. Longest Substring Without Repeating Characters',
    code: `def lengthOfLongestSubstring(s):
    window = set()
    left = 0
    res = 0
    for right in range(len(s)):
        while s[right] in window:
            window.remove(s[left])
            left += 1
        window.add(s[right])
        res = max(res, right - left + 1)
    return res`,
    fill: [{ line: 6, hint: 'remove the leftmost character from the window' }, { line: 9, hint: 'update res with the window length' }],
    hop: [[4, 'len(s)'], [6, 's[left]'], [9, 'res, right - left + 1']], rename: ['window', 'chars'], wrong: [[10, 'left'], [2, 'right']],
  },
  {
    name: 'Binary search', title: '704. Binary Search',
    code: `def search(nums, target):
    left = 0
    right = len(nums) - 1
    while left <= right:
        mid = (left + right) // 2
        if nums[mid] == target:
            return mid
        if nums[mid] < target:
            left = mid + 1
        else:
            right = mid - 1
    return -1`,
    fill: [
      { line: 4, hint: 'compute mid, the midpoint of left and right', alt: ['        mid = left + (right - left) // 2', '        mid = (right + left) // 2'] },
      { line: 2, hint: 'point right at the last element' },
      { line: 8, hint: 'the target is in the right half, so move left', alt: ['            left = 1 + mid'] },
    ],
    hop: [[4, 'left + right'], [2, 'nums']], rename: ['mid', 'middle'], wrong: [[6, 'left'], [5, 'nums']],
  },
  {
    name: 'Stack and queue', title: '20. Valid Parentheses',
    code: `def isValid(s):
    stack = []
    pairs = {')': '(', ']': '[', '}': '{'}
    for ch in s:
        if ch in pairs:
            top = stack.pop() if stack else ''
            if top != pairs[ch]:
                return False
        else:
            stack.append(ch)
    return not stack`,
    fill: [{ line: 1, hint: 'create an empty stack' }, { line: 9, hint: 'push ch onto the stack' }],
    hop: [[9, 'ch'], [0, 's']], rename: ['stack', 'opened'], wrong: [[10, 'pairs'], [7, 'True']],
  },
  {
    name: 'Linked list', title: '206. Reverse Linked List',
    code: `def reverseList(head):
    prev = None
    curr = head
    while curr:
        nxt = curr.next
        curr.next = prev
        prev = curr
        curr = nxt
    return prev`,
    fill: [{ line: 4, hint: 'save the next node as nxt' }, { line: 5, hint: 'reverse the current pointer' }, { line: 7, hint: 'advance to the next node' }],
    hop: [[0, 'head']], rename: ['curr', 'node'], wrong: [[8, 'curr'], [6, 'head'], [7, 'prev']],
  },
  {
    name: 'Binary tree', title: '104. Maximum Depth of Binary Tree',
    code: `def maxDepth(root):
    if not root:
        return 0
    left = maxDepth(root.left)
    right = maxDepth(root.right)
    return max(left, right) + 1`,
    fill: [{ line: 4, hint: 'compute right, the depth of the right subtree' }, { line: 2, hint: 'an empty node has depth 0' }],
    hop: [[3, 'root.left'], [4, 'root.right'], [5, 'left, right']], rename: ['root', 'node'], wrong: [[2, 'root'], [5, '2']],
  },
  {
    name: 'DFS / BFS', title: '102. Binary Tree Level Order Traversal',
    code: `def levelOrder(root):
    res = []
    queue = deque([root])
    while queue:
        level = []
        for _ in range(len(queue)):
            node = queue.popleft()
            level.append(node.val)
            if node.left:
                queue.append(node.left)
            if node.right:
                queue.append(node.right)
        res.append(level)
    return res`,
    fill: [{ line: 6, hint: 'take node from the front of the queue' }, { line: 7, hint: 'record the value of node' }, { line: 9, hint: 'enqueue the left child' }],
    hop: [[5, 'len(queue)'], [2, '[root]'], [7, 'node.val'], [11, 'node.right']], rename: ['queue', 'q'], wrong: [[13, 'level'], [3, 'res']],
  },
  {
    name: 'Dynamic programming', title: '322. Coin Change',
    code: `def coinChange(coins, amount):
    dp = [float('inf')] * (amount + 1)
    dp[0] = 0
    for i in range(1, amount + 1):
        for coin in coins:
            if i >= coin:
                dp[i] = min(dp[i], dp[i - coin] + 1)
    return dp[amount]`,
    fill: [{ line: 2, hint: 'amount 0 needs 0 coins' }, { line: 6, hint: 'state transition: use the current coin or not' }],
    hop: [[6, 'dp[i], dp[i - coin] + 1'], [3, '1, amount + 1']], rename: ['dp', 'memo'], wrong: [[5, 'coins'], [2, '1']],
  },
]
