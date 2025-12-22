import { DeployFunction } from "hardhat-deploy/types";
import { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy } = hre.deployments;

  const deployedShadowDrive = await deploy("ShadowDrive", {
    from: deployer,
    log: true,
  });

  console.log(`ShadowDrive contract: `, deployedShadowDrive.address);
};
export default func;
func.id = "deploy_shadowDrive"; // id required to prevent reexecution
func.tags = ["ShadowDrive"];
