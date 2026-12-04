export const factoryAbi = [
  {
    type: 'function', name: 'createGoal', stateMutability: 'nonpayable',
    inputs: [
      { name: 'name', type: 'string' }, { name: 'target', type: 'uint256' }, { name: 'dueDate', type: 'uint64' },
      { name: 'recipient', type: 'address' }, { name: 'profile', type: 'uint8' }, { name: 'assets', type: 'address[]' },
    ],
    outputs: [{ name: 'vault', type: 'address' }],
  },
  { type: 'function', name: 'depositTo', stateMutability: 'nonpayable', inputs: [{ name: 'vault', type: 'address' }, { name: 'amount', type: 'uint256' }], outputs: [] },
  { type: 'function', name: 'goalsOf', stateMutability: 'view', inputs: [{ name: 'owner', type: 'address' }], outputs: [{ type: 'address[]' }] },
  {
    type: 'event', name: 'GoalCreated',
    inputs: [
      { name: 'owner', type: 'address', indexed: true }, { name: 'vault', type: 'address', indexed: true },
      { name: 'target', type: 'uint256', indexed: false }, { name: 'dueDate', type: 'uint64', indexed: false },
      { name: 'profile', type: 'uint8', indexed: false }, { name: 'name', type: 'string', indexed: false },
    ],
  },
] as const;

export const vaultAbi = [
  { type: 'function', name: 'deposit', stateMutability: 'nonpayable', inputs: [{ name: 'amount', type: 'uint256' }], outputs: [] },
  { type: 'function', name: 'exit', stateMutability: 'nonpayable', inputs: [], outputs: [] },
  { type: 'function', name: 'payout', stateMutability: 'nonpayable', inputs: [], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'setOperatorEnabled', stateMutability: 'nonpayable', inputs: [{ name: 'on', type: 'bool' }], outputs: [] },
  { type: 'function', name: 'setRecipient', stateMutability: 'nonpayable', inputs: [{ name: 'next', type: 'address' }], outputs: [] },
  { type: 'function', name: 'target', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'dueDate', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint64' }] },
  { type: 'function', name: 'profile', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint8' }] },
  { type: 'function', name: 'paid', stateMutability: 'view', inputs: [], outputs: [{ type: 'bool' }] },
  { type: 'function', name: 'operatorEnabled', stateMutability: 'view', inputs: [], outputs: [{ type: 'bool' }] },
  { type: 'function', name: 'recipient', stateMutability: 'view', inputs: [], outputs: [{ type: 'address' }] },
  { type: 'function', name: 'totalValue', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'debt', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'assetList', stateMutability: 'view', inputs: [], outputs: [{ type: 'address[]' }] },
  { type: 'function', name: 'price', stateMutability: 'view', inputs: [{ name: 'asset', type: 'address' }], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'loanStatus', stateMutability: 'view', inputs: [], outputs: [{ name: 'debtNow', type: 'uint256' }, { name: 'limit', type: 'uint256' }] },
] as const;

export const erc20Abi = [
  { type: 'function', name: 'approve', stateMutability: 'nonpayable', inputs: [{ name: 'spender', type: 'address' }, { name: 'amount', type: 'uint256' }], outputs: [{ type: 'bool' }] },
  { type: 'function', name: 'balanceOf', stateMutability: 'view', inputs: [{ name: 'a', type: 'address' }], outputs: [{ type: 'uint256' }] },
] as const;
