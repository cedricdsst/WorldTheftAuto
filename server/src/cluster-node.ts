import WebSocket from "ws";
import {GAME_CONFIG,getEquippedWeapon,normalizedAimDirection,raySphereIntersectionDistance,type PlayerInputMessage,type PlayerState,type ServerMessage,type Vector3Data} from "@mmo/shared";
import {GameWorld} from "./game.js";

type GatewayCommand=
  |{type:"create_player";state:PlayerState}
  |{type:"remove_player";playerId:string}
  |{type:"player_input";playerId:string;input:PlayerInputMessage}
  |{type:"cross_attack";attacker:PlayerState;targetId:string;aimDirection:Vector3Data};

const serverId=process.env.SERVER_ID??"server-a",url=process.env.GATEWAY_URL??"ws://localhost:3000/internal";
let socket:WebSocket;
const send=(message:unknown)=>socket.readyState===WebSocket.OPEN&&socket.send(JSON.stringify(message));
const world=new GameWorld(serverId,(event:ServerMessage)=>send({type:"server_event",serverId,event}));
const crossAttackCooldowns=new Map<string,number>();
function connect(){socket=new WebSocket(url);socket.on("open",()=>{send({type:"register_server",serverId});console.info(`[${serverId}] connected to gateway`);});socket.on("message",raw=>{const msg=JSON.parse(raw.toString()) as GatewayCommand;if(msg.type==="create_player")world.importPlayer(msg.state);else if(msg.type==="remove_player")world.removePlayer(msg.playerId);else if(msg.type==="player_input")world.setInput(msg.playerId,msg.input);else if(msg.type==="cross_attack"){const target=world.players.get(msg.targetId)?.state,weapon=getEquippedWeapon(msg.attacker.inventory),now=Date.now(),last=crossAttackCooldowns.get(msg.attacker.id)??0,origin={x:msg.attacker.position.x,y:GAME_CONFIG.playerAimHeight,z:msg.attacker.position.z},aim=normalizedAimDirection(msg.aimDirection,msg.attacker.rotationY),hit=target?raySphereIntersectionDistance(origin,aim,{x:target.position.x,y:GAME_CONFIG.playerAimHeight,z:target.position.z},GAME_CONFIG.playerHitRadius):undefined;if(!target||!weapon||weapon.mode==="melee"||now-last<weapon.cooldownMs||!target.isAlive||hit===undefined||hit>weapon.range)return;crossAttackCooldowns.set(msg.attacker.id,now);const end={x:target.position.x,y:GAME_CONFIG.playerAimHeight,z:target.position.z};send({type:"server_event",serverId,event:{type:"laser_event",attackerId:msg.attacker.id,targetId:target.id,weaponId:weapon.id,origin,end,serverTick:world.tick}});world.applyExternalDamage(target.id,msg.attacker.id,weapon.damage);}});socket.on("close",()=>setTimeout(connect,1000));socket.on("error",()=>{});}
setInterval(()=>world.update(1/GAME_CONFIG.serverTickRate),1000/GAME_CONFIG.serverTickRate);
setInterval(()=>send({type:"state_update",serverId,states:[...world.players.values()].map(p=>p.state),tick:world.tick}),1000/GAME_CONFIG.snapshotRate);
connect();
