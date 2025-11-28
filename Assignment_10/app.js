// app.js - frontend logic (ethers v6)

const contractAddress = "0x0039cdEe32c780c32a0f0f4657fE7aF92Fc73738";

// ABI
const contractABI = [
  "function betAmount() view returns (uint256)",
  "function play(uint8 playerMove) payable",
  "function getBalance() view returns (uint256)",
  "event GameResult(address indexed player, uint8 playerMove, uint8 computerMove, uint8 result, uint256 bet)"
];

let provider;
let signer;
let contract;
let userAddress;

const connectBtn = document.getElementById("connectBtn");
const accountSpan = document.getElementById("account");
const resultText = document.getElementById("result-text");
const betAmtSpan = document.getElementById("bet-amt");
const contractBalanceSpan = document.getElementById("contract-balance");

// --- INIT ---
async function init() {
  if (!window.ethereum) {
    connectBtn.innerText = "MetaMask not found";
    connectBtn.disabled = true;
    return;
  }

  provider = new ethers.BrowserProvider(window.ethereum);
  contract = new ethers.Contract(contractAddress, contractABI, provider);

  try {
    await refreshBetAndBalance();
  } catch (e) {
    console.warn("Init read error:", e);
  }
}

// --- CONNECT WALLET ---
connectBtn.addEventListener("click", async () => {
  try {
    await window.ethereum.request({ method: "eth_requestAccounts" });

    provider = new ethers.BrowserProvider(window.ethereum);
    signer = await provider.getSigner();
    userAddress = await signer.getAddress();

    accountSpan.innerText = `${userAddress.slice(0, 6)}...${userAddress.slice(-4)}`;

    contract = new ethers.Contract(contractAddress, contractABI, signer);

    await refreshBetAndBalance();
  } catch (err) {
    console.error(err);
    alert("Не удалось подключиться к кошельку");
  }
});

// --- REFRESH DATA ---
async function refreshBetAndBalance() {
  try {
    const betWei = await contract.betAmount();
    betAmtSpan.innerText = ethers.formatEther(betWei);

    const balWei = await contract.getBalance();
    contractBalanceSpan.innerText = ethers.formatEther(balWei);
  } catch (e) {
    console.error("refresh error", e);
  }
}

// --- MOVE TEXT ---
function moveToText(m) {
  if (m === 0) return "Rock";
  if (m === 1) return "Paper";
  return "Scissors";
}

// --- BUTTON HANDLERS ---
document.querySelectorAll(".choice").forEach(el => {
  el.addEventListener("click", async () => {
    if (!contract || !signer) {
      alert("Подключите кошелек сначала (Connect Wallet).");
      return;
    }
    const move = Number(el.dataset.move);
    await playMove(move);
  });
});

// --- PLAY MOVE ---
async function playMove(move) {
  try {
    resultText.innerText = "Waiting for transaction... Confirm in MetaMask.";

    const betWei = await contract.betAmount();

    const tx = await contract.play(move, { value: betWei });
    resultText.innerText = "Transaction sent. Waiting for confirmation...";

    const receipt = await tx.wait();

    const iface = new ethers.Interface(contractABI);
    let found = false;

    for (const log of receipt.logs) {
      try {
        const parsed = iface.parseLog(log);

        if (parsed && parsed.name === "GameResult") {
          const playerMove = Number(parsed.args.playerMove);
          const computerMove = Number(parsed.args.computerMove);
          const result = Number(parsed.args.result);

          let text = `You: ${moveToText(playerMove)} — Computer: ${moveToText(computerMove)}. `;

          if (result === 0) text += "Draw — your bet was refunded.";
          else if (result === 1) text += "You win! (payout sent)";
          else text += "You lost. Better luck next time.";

          resultText.innerText = text;
          found = true;
          break;
        }
      } catch (e) {}
    }

    if (!found) {
      resultText.innerText = "Transaction confirmed, but no GameResult event found.";
    }

    await refreshBetAndBalance();
  } catch (err) {
    console.error(err);
    resultText.innerText = "Ошибка: " + (err?.message || err);
  }
}

// --- START ---
init();
