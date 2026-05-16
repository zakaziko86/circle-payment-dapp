require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const API_KEY = process.env.CIRCLE_API_KEY;
const BASE = 'https://api.circle.com';
const CONTRACT_ID = process.argv[2] || process.env.CONTRACT_ID;

async function api(path) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Authorization': `Bearer ${API_KEY}` },
  });
  return res.json();
}

async function main() {
  if (!CONTRACT_ID) {
    console.error('Usage: node check-deployment.js <contractId>');
    console.error('Or set CONTRACT_ID in .env');
    process.exit(1);
  }

  console.log(`\n=== Checking Deployment: ${CONTRACT_ID} ===\n`);

  const res = await api(`/v1/scp/contract/${CONTRACT_ID}`);
  const contract = res.data?.contract;

  if (!contract) {
    console.log('Response:', JSON.stringify(res, null, 2));
    return;
  }

  console.log(`Name: ${contract.name}`);
  console.log(`Address: ${contract.contractAddress || 'Pending...'}`);
  console.log(`Blockchain: ${contract.blockchain}`);
  console.log(`Status: ${contract.deploymentStatus}`);

  if (contract.deploymentStatus === 'COMPLETE') {
    console.log(`\n=== DEPLOYMENT COMPLETE ===`);
    console.log(`\nAdd to .env:`);
    console.log(`CONTRACT_ADDRESS=${contract.contractAddress}`);
    console.log(`CONTRACT_ID=${CONTRACT_ID}`);
  } else if (contract.deploymentStatus === 'FAILED') {
    console.log(`\nDeployment failed:`);
    console.log(`Reason: ${contract.deploymentErrorReason}`);
    console.log(`Details: ${contract.deploymentErrorDetails}`);
  } else {
    console.log(`\nStill deploying... Check again in 30 seconds.`);
  }
}

main().catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});
