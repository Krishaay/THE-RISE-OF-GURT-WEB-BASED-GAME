import Phaser from "../lib/phaser.js";
import { SCENE_KEYS } from "./scene-keys.js";
import { FlowField } from "./flowfield.js";
import { PlayerCombat } from "./combat.js";
import { SprintEffects } from "./sprint.js";
import { ShopMenu } from "./shop.js";
import { PlayerBow } from "./bow.js";
import { PlayerBars } from "./bars.js";

const CHASE_RANGE = 350;  // enemies closer than this chase the player
const AWAKE_RANGE = 600;  // enemies further than this are off screen: hidden and paused
const ATTACK_RANGE = 20;
const REPLAN_DELAY = 600; // ms

export class MainScene extends Phaser.Scene{
    constructor()
    {
        super({
            key: SCENE_KEYS.MAIN_SCENE,
        })
        console.log(SCENE_KEYS.MAIN_SCENE);
    }

    create(){
        console.log('create');
        this.cameras.main.roundPixels = true;
        const POTION_FRAME = 146; 
        this.input.addPointer(3);

        const map = this.make.tilemap({
            key: "map",
            insertNull: true // no Tile objects for empty cells (saves ~1.6 million objects)
        });
        const tileset1 = map.addTilesetImage('hyptosis', 'hyptosis');
        const tileset2 = map.addTilesetImage('Slates', 'Slates');
        const tileset3 = map.addTilesetImage('terrain', 'terrain');
        const tileset4 = map.addTilesetImage('crops', 'crops');
        const tilesetCollision = map.addTilesetImage('collisionBlocks', 'collisionBlocks');

        const waterLayer = map.createLayer('water', [tileset1, tileset2, tileset3, tileset4, tilesetCollision]);
        const groundLayer = map.createLayer('ground', [tileset1, tileset2, tileset3, tileset4, tilesetCollision]);
        const groundLayer2 = map.createLayer('ground2', [tileset1, tileset2, tileset3, tileset4, tilesetCollision]);
        const pathLayer = map.createLayer('paths', [tileset1, tileset2, tileset3, tileset4, tilesetCollision]);
        const buildLayer1 = map.createLayer('build1', [tileset1, tileset2, tileset3, tileset4, tilesetCollision]);
        const intrLayer = map.createLayer('interior', [tileset1, tileset2, tileset3, tileset4, tilesetCollision]);
        const buildLayer2 = map.createLayer('build2', [tileset1, tileset2, tileset3, tileset4, tilesetCollision]);
        const topsLayer = map.createLayer('tops', [tileset1, tileset2, tileset3, tileset4, tilesetCollision]);
        const collisionLayer = map.createLayer('collisions', [tilesetCollision]);
        const ForegroundLayer1 = map.createLayer('foreground1', [tileset1, tileset2, tileset3, tileset4]);
        const ForegroundLayer2 = map.createLayer('foreground2', [tileset1, tileset2, tileset3, tileset4]);

        collisionLayer.setCollisionFromCollisionGroup()
        collisionLayer.setCollisionByProperty({ collides: true });
        this.createWallBodies(collisionLayer, waterLayer);

        collisionLayer.setVisible(false);
        this.enemies = [];

        groundLayer.setCullPadding(1, 1);
        groundLayer2.setCullPadding(1, 1);
        buildLayer1.setCullPadding(2, 2);
        buildLayer2.setCullPadding(2, 2);
        intrLayer.setCullPadding(2, 2);
        topsLayer.setCullPadding(2, 2);
        pathLayer.setCullPadding(1, 1);

        this.isMobile = this.sys.game.device.input.touch;

        this.wasPaused = false;
        this.releaseJoystick = null;
        this.mobileControls = {
            moveX: 0,
            moveY: 0,
            attack: false,
            sprint: false,
            potion: false
        };

        const createOnce = (key, config) => {
            if (!this.anims.exists(key)) {
                this.anims.create({ key, ...config });
            }
        };

        this.grid = [];
        for (let y = 0; y < map.height; y++) {
            this.grid[y] = [];
            for (let x = 0; x < map.width; x++) {
                const tile = collisionLayer.getTileAt(x, y);

                // 0 = walkable, 1 = blocked
                this.grid[y][x] = tile && tile.collides ? 1 : 0;
            }
        }            
        this.flowField = new FlowField(this.grid);

        this.vxp = 0;
        this.vyp = 0;



        // player anims
        createOnce('walk-down', {
            frames: this.anims.generateFrameNumbers('player', { start: 0, end: 2 }),
            frameRate: 8,
            repeat: -1
        });

        createOnce('walk-left', {
            frames: this.anims.generateFrameNumbers('player', { start: 3, end: 5 }),
            frameRate: 8,
            repeat: -1
        });

        createOnce('walk-right', {
            frames: this.anims.generateFrameNumbers('player', { start: 6, end: 8 }),
            frameRate: 8,
            repeat: -1
        });

        createOnce('walk-up', {
            frames: this.anims.generateFrameNumbers('player', { start: 9, end: 11 }),
            frameRate: 8,
            repeat: -1
        });

        createOnce('walk-downright', {
            frames: this.anims.generateFrameNumbers('player', { start: 12, end: 14 }),
            frameRate: 8,
            repeat: -1
        });

        createOnce('walk-downleft', {
            frames: this.anims.generateFrameNumbers('player', { start: 15, end: 17 }),
            frameRate: 8,
            repeat: -1
        });

        createOnce('walk-upleft', {
            frames: this.anims.generateFrameNumbers('player', { start: 18, end: 20 }),
            frameRate: 8,
            repeat: -1
        });

        createOnce('walk-upright', {
            frames: this.anims.generateFrameNumbers('player', { start: 21, end: 23 }),
            frameRate: 8,
            repeat: -1
        });

        createOnce('idle-down', {
            frames: [{ key: 'player', frame: 1 }],
            frameRate: 1
        });

        createOnce('idle-downright', {
            frames: [{ key: 'player', frame: 13 }],
            frameRate: 1
        });

        createOnce('idle-downleft', {
            frames: [{ key: 'player', frame: 16 }],
            frameRate: 1
        });

        createOnce('idle-up', {
            frames: [{ key: 'player', frame: 10 }],
            frameRate: 1
        });

        createOnce('idle-upleft', {
            frames: [{ key: 'player', frame: 10 }],
            frameRate: 19
        });

        createOnce('idle-upright', {
            frames: [{ key: 'player', frame: 10 }],
            frameRate: 22
        });

        createOnce('idle-left', {
            frames: [{ key: 'player', frame: 4 }],
            frameRate: 1
        });

        createOnce('idle-right', {
            frames: [{ key: 'player', frame: 7 }],
            frameRate: 1
        });

        this.keys = this.input.keyboard.addKeys({
            up: Phaser.Input.Keyboard.KeyCodes.W,
            down: Phaser.Input.Keyboard.KeyCodes.S,
            left: Phaser.Input.Keyboard.KeyCodes.A,
            right: Phaser.Input.Keyboard.KeyCodes.D
        });
        this.arrowKeys = this.input.keyboard.createCursorKeys(); 
        this.attackKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
        this.sprintKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT);


        this.player = this.matter.add.sprite(7904, 9984, 'player', 1);
        this.player.setRectangle(this.player.width * 0.5, this.player.height * 0.25, {
            chamfer: 0,
        });
        this.player.setOrigin(0.5, 0.8);

        this.cameras.main.setBounds(0, 0, map.widthInPixels, map.heightInPixels);
        this.matter.world.setBounds(0, 0, map.widthInPixels, map.heightInPixels);
        this.cameras.main.startFollow(this.player, true, 1, 1);
        this.cameras.main.setRoundPixels(true);
        this.cameras.main.setZoom(1.5);
        this.cameras.main.fadeIn(400);

        ForegroundLayer1.setDepth(100000000);
        ForegroundLayer2.setDepth(100000001);
        this.player.setDepth(5);
        this.player.setMass(5);

        //shopkeeper
        this.anims.create({
            key: 'shop_idle',
            frames: this.anims.generateFrameNumbers('shopkeeper', { start: 1, end: 1 }),
            frameRate: 4,
            repeat: -1
        });

        this.shopkeeper = this.matter.add.sprite(8154, 9748, 'shopkeeper', 1);
        this.shopkeeper.body.allowGravity = false;
        this.shopkeeper.play('shop_idle');
        this.shopkeeper.setVisible(false);
        this.potionCount = 0;
        this.potionHealAmount = 30; 
        this.potionKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.Q);


        //player health stuff
        this.playermaxHealth = 100;
        this.playerhealth = 100;

        this.bars = new PlayerBars(this);


        //stamina
        this.playerMaxStamina = 100;
        this.playerStamina = 100;
        this.staminaRegenRate = 10;
        this.staminaRegenDelay = 1000; //1 sec delay
        this.lastStaminaUseTime = 0;
        this.updateHealthBar();
        this.updateStaminaBar();


        //potions
        this.potionCount = 0;
        this.potionHealAmount = 30; 
        this.potionIcon = this.add.sprite(201, 188, 'items', POTION_FRAME)
            .setScrollFactor(0)
            .setScale(0.8)
            .setDepth(1000000000000005);
        this.potionCountText = this.add.text(212, 175, "x0", {
            fontSize: "20px",
            fontFamily: "Arial",
            color: "#ffffff",
            stroke: "#000000",
            strokeThickness: 3,
        })
        .setScrollFactor(0)
        .setDepth(1000000000000001);


        //arrows (hidden until the player owns a bow)
        this.arrowIcon = this.add.sprite(201, 216, 'items', 99)
            .setScrollFactor(0)
            .setScale(0.8)
            .setDepth(1000000000000005)
            .setVisible(false);
        this.arrowCountText = this.add.text(212, 203, "x0", {
            fontSize: "20px",
            fontFamily: "Arial",
            color: "#ffffff",
            stroke: "#000000",
            strokeThickness: 3,
        })
        .setScrollFactor(0)
        .setDepth(1000000000000001)
        .setVisible(false);


        //score
        this.score = 0;
        this.scoreText = null;
        this.scoreText = this.add.text(
            this.cameras.main.width - 222, // leaves room for the pause button
            105,                       
            'Score: 0',
            {
                fontFamily: 'Arial',
                fontSize: '20px',
                color: '#ffffff',
                stroke: '#000000',
                strokeThickness: 3,
            }
        );
        this.scoreText.setOrigin(1, 0); // Align to top-right corner
        this.scoreText.setScrollFactor(0);
        this.scoreText.setDepth(100000000011);


        //monsies
        this.money = 0;
        this.moneyText = 0;
        this.moneyIcon = null;
        this.coinIcon = this.add.image(30, 80, 'coin'); 
        this.coinIcon.setOrigin(0, 0.5);
        this.coinIcon.setScale(0.08); 
        this.coinIcon.setScrollFactor(0); 
        this.coinIcon.setPosition(192, 160); 
        this.coinIcon.setDepth(100000000011);

        this.moneyText = this.add.text(60, 80, '0', { 
            fontFamily: 'Arial',
            fontSize: '20px',
            color: '#ffffff',
            stroke: '#000000',
            strokeThickness: 3,
        });
        this.moneyText.setOrigin(0, 0.5);
        this.moneyText.setScrollFactor(0);
        this.moneyText.setPosition(212, 160);
        this.moneyText.setDepth(100000000011);


        // interiors
        this.castle      = new Phaser.Geom.Rectangle(7712, 4640, 864, 350);
        this.tavern      = new Phaser.Geom.Rectangle(8022, 9686, 404, 298);
        this.townhall    = new Phaser.Geom.Rectangle(7552, 10944, 832, 352);
        this.weaponsmith = new Phaser.Geom.Rectangle(6720, 9728, 336, 220);


        // shopping
        this.shopText = this.add.text(this.cameras.main.width / 2, 440, "", {
            fontFamily: "Georgia, serif",
            fontSize: "16px",
            color: "#f3e6cc",
            backgroundColor: "#3d2616",
            padding: { x: 12, y: 6 }
        });
        this.shopText.setOrigin(0.5);
        this.shopText.setDepth(100000000011);
        this.shopText.setVisible(false);
        this.shopText.setScrollFactor(0);
        this.setupPause(); // before the shop, so Esc closes an open shop instead of pausing
        this.shop = new ShopMenu(this);

        //purchase areas
        this.tavernshop  = new Phaser.Geom.Rectangle(8096, 9792, 96, 64);
        this.smithshop   = new Phaser.Geom.Rectangle(6752, 9850, 128, 54);


        // shadows
        this.shadowTexture = this.make.graphics()
        .fillStyle(0x000000, 0.2)
        .fillEllipse(16, 8, 16, 8)
        .generateTexture('shadow', 32, 16);

        this.playerShadow = this.add.image(this.player.x, this.player.y, 'shadow');
        this.playerShadow.setOrigin(0.5, 0.1);
        this.playerShadow.setDepth(this.player.depth - 1);


        // Enemy-1 - armored swordsman
        createOnce('enemy1-idle', {
            frames: this.anims.generateFrameNumbers('enemy1-walk', { start: 22, end: 23 }),
            frameRate: 8,
            repeat: -1
        });

        createOnce('enemy1-walk-up', {
            frames: this.anims.generateFrameNumbers('enemy1-walk', { start: 0, end: 8 }),
            frameRate: 8,
            repeat: -1,
            yoyo: true
        });

        createOnce('enemy1-walk-left', {
            frames: this.anims.generateFrameNumbers('enemy1-walk', { start: 9, end: 17 }),
            frameRate: 8,
            repeat: -1,
            yoyo: true
        });

        createOnce('enemy1-walk-down', {
            frames: this.anims.generateFrameNumbers('enemy1-walk', { start: 18, end: 26 }),
            frameRate: 8,
            repeat: -1
        });

        createOnce('enemy1-walk-right', {
            frames: this.anims.generateFrameNumbers('enemy1-walk', { start: 27, end: 35 }),
            frameRate: 8,
            repeat: -1,
            yoyo: true
        });

        createOnce('enemy1-attack-up', {
            frames: this.anims.generateFrameNumbers('enemy1-attack', { start: 0, end: 5 }),
            frameRate: 10,
            repeat: 0
        });

        createOnce('enemy1-attack-left', {
            frames: this.anims.generateFrameNumbers('enemy1-attack', { start: 6, end: 11 }),
            frameRate: 10,
            repeat: 0
        });

        createOnce('enemy1-attack-down', {
            frames: this.anims.generateFrameNumbers('enemy1-attack', { start: 12, end: 17 }),
            frameRate: 10,
            repeat: 0
        });

        createOnce('enemy1-attack-right', {
            frames: this.anims.generateFrameNumbers('enemy1-attack', { start: 18, end: 23 }),
            frameRate: 10,
            repeat: 0
        });


        // this.enemies = this.add.group({
        //     classType: Phaser.Physics.Matter.Sprite,
        //     runChildUpdate: true
        // });

        this.sortables = this.add.group();
        this.sortables.add(this.player);
        this.combat = new PlayerCombat(this);
        this.bow = new PlayerBow(this, (x, y) => this.isArrowWall(x, y));
        this.sprintEffects = new SprintEffects(this);
        this.lastDirection = 'down';

        const enemyPositions = [
            { x: 8576, y: 6144 }, // 468,462
            { x: 8992, y: 6912 }, // 481,486
            { x: 8832, y: 7360 }, // 476,500
            { x: 8352, y: 7808 }, // 461,514
            { x: 7808, y: 8800 }, // 444,545
            { x: 7840, y: 8704 }, // 445,542
            { x: 6400, y: 8192 }, // 400,526
            { x: 6432, y: 8768 }, // 401,544

            // farm roads
            { x: 6352, y: 9168 },
            { x: 6000, y: 8688 },
            { x: 7536, y: 8784 },
            { x: 6640, y: 8368 },
            { x: 6992, y: 8112 },
            { x: 7280, y: 8240 },
            { x: 7056, y: 7728 },
            { x: 7696, y: 7568 },
            { x: 7920, y: 7888 },
            { x: 8272, y: 7344 },
            { x: 8080, y: 8144 },
            { x: 8240, y: 9008 },

            // north road, village and castle
            { x: 8208, y: 5840 },
            { x: 9008, y: 6416 },
            { x: 9104, y: 6128 },
            { x: 8176, y: 5456 },
            { x: 7632, y: 5296 },
            { x: 8688, y: 5136 },
        ];

        enemyPositions.forEach(pos => {
            const enemy = this.matter.add.sprite(pos.x, pos.y, 'enemy1-walk', 0);
            enemy.setDepth(5);
            enemy.setRectangle(enemy.width * 0.5, enemy.height * 0.25);
            enemy.setOrigin(0.5, 0.8);
            enemy.setFixedRotation();
            enemy.setStatic(false);
            enemy.setCollisionCategory(0x0002);
            enemy.setIgnoreGravity(true);
            enemy.anims.play('enemy1-idle');
            enemy.health = 100;
            enemy.attacking = false;
            enemy.isDead = false;
            enemy.nextPoint = null;
            enemy.replanAt = 0;
            enemy.asleep = false;
            enemy.speed = 1.5;
            enemy.spawnX = pos.x;
            enemy.spawnY = pos.y;
            enemy.knockUntil = 0;
            enemy.alertUntil = 0; // chases from any distance until then (set when shot)

            const shadow = this.add.image(enemy.x, enemy.y, 'shadow');
            shadow.setOrigin(0.5, 0.5);
            shadow.setDepth(enemy.depth - 1);
            enemy.shadow = shadow;

            this.enemies.push(enemy);
        });
        
        this.enemySpeed = 0.85;


        this.buildLayer2 = buildLayer2;
        this.topsLayer   = topsLayer;

        this.lastDamageTime = 0;
        this.damageCooldown = 100;

        this.matter.world.on('collisionstart', (event) => {
            
            event.pairs.forEach(pair => {
                const { bodyA, bodyB } = pair;

                const isEnemyHitPlayer =
                    (bodyA.label === 'enemyAttackHitbox' && bodyB.gameObject === this.player) ||
                    (bodyB.label === 'enemyAttackHitbox' && bodyA.gameObject === this.player);

                if (isEnemyHitPlayer) {
                    const now = this.time.now;
                    if (now - this.lastDamageTime > this.damageCooldown && !this.player.dead) {
                        this.lastDamageTime = now;
                        this.damagePlayer(10);
                    }
                }
            });
        });

        if(this.isMobile){
            this.createMobileControls();
        }

    }

    setupPause() {
        const x = this.cameras.main.width - 192, y = 116;
        const icon = this.add.graphics().setScrollFactor(0).setDepth(100000000011);
        icon.fillStyle(0x1c100a).fillRect(x - 14, y - 14, 28, 28);
        icon.fillStyle(0xd4af37).fillRect(x - 13, y - 13, 26, 26);
        icon.fillStyle(0x6b4226).fillRect(x - 11, y - 11, 22, 22);
        icon.fillStyle(0xf3e6cc).fillRect(x - 6, y - 6, 4, 12).fillRect(x + 2, y - 6, 4, 12);
        // the touch area is bigger than the picture
        this.add.rectangle(x, y, 44, 44, 0, 0).setScrollFactor(0).setDepth(1000000001)
            .setInteractive({ useHandCursor: true })
            .on('pointerdown', () => this.pauseGame());

        for (const key of ['ESC', 'P']) {
            this.input.keyboard.on('keydown-' + key, event => {
                if (!event.repeat) this.pauseGame();
            });
        }

        // also pause when the player switches tab or app
        const onHidden = () => this.pauseGame();
        this.game.events.on(Phaser.Core.Events.HIDDEN, onHidden);
        this.events.once('shutdown', () => this.game.events.off(Phaser.Core.Events.HIDDEN, onHidden));
    }

    pauseGame() {
        if (this.player.dead || this.shop.isOpen || !this.scene.isActive()) return;

        // let go of everything: a key released during the pause would otherwise stay pressed
        this.input.keyboard.resetKeys();
        this.bow.drawing = false;
        if (this.releaseJoystick) this.releaseJoystick();
        this.mobileControls.sprint = false;
        this.mobileControls.bow = false;

        this.wasPaused = true;
        this.scene.launch(SCENE_KEYS.PAUSE_SCENE);
        this.scene.pause();
    }

    // The game clock keeps running during a pause, so move every stored time along with it.
    skipPausedTime(ms) {
        this.lastStaminaUseTime += ms;
        this.lastDamageTime += ms;
        this.combat.lastSwingEnd += ms;
        for (const enemy of this.enemies) {
            for (const key of ['freezeUntil', 'knockStart', 'knockUntil', 'alertUntil', 'replanAt']) {
                if (enemy[key]) enemy[key] += ms;
            }
        }
    }

    update(time, delta){
        if (this.wasPaused) {
            this.wasPaused = false;
            this.skipPausedTime(Math.max(0, time - this.lastUpdate - delta));
        }
        this.lastUpdate = time;

        this.player.setVelocity(0);
        let baseSpeed = 110;
        let speed = baseSpeed;
        let sprinting = false;
        const dist = (speed * delta) / 1000;

        // setDepth makes Phaser re-sort everything, so only call it on a real change
        this.sortables.getChildren().forEach(child => {
            if (child.depth !== child.y) child.setDepth(child.y);
        });

        if (this.playerShadow.depth !== this.player.depth - 1) {
            this.playerShadow.setDepth(this.player.depth - 1);
        }

        this.playerShadow.setPosition(this.player.x, this.player.y);

        let vx = 0;
        let vy = 0;
        vx = this.mobileControls.moveX;
        vy = this.mobileControls.moveY;
        if((this.keys.left.isDown || this.arrowKeys.left.isDown || this.mobileControls.left ) && (this.keys.right.isDown || this.arrowKeys.right.isDown || this.mobileControls.right))
        {
            if(this.vxp == 1)
            {vx = 1;}
            else
            {vx = -1;}
        }
        else if(
            this.keys.right.isDown ||
            this.arrowKeys.right.isDown ||
            this.mobileControls.right
        ){
            vx = 1;
        }
        else if(
            this.keys.left.isDown ||
            this.arrowKeys.left.isDown ||
            this.mobileControls.left
        ){
            vx = -1;
        }
        
        if((this.keys.up.isDown || this.arrowKeys.up.isDown || this.mobileControls.up) && (this.keys.down.isDown || this.arrowKeys.down.isDown || this.mobileControls.down))
        {
            if(this.vyp == 1)
            {vy = 1;}
            else
            {vy = -1;}
        }
        else if(this.keys.up.isDown || this.arrowKeys.up.isDown || this.mobileControls.up){
            vy = -1;
        }
        else if(this.keys.down.isDown || this.arrowKeys.down.isDown || this.mobileControls.down){
            vy = 1;
        }

        vx = Math.abs(vx) < 0.2 ? 0 : Math.sign(vx);
        vy = Math.abs(vy) < 0.2 ? 0 : Math.sign(vy);

        if (this.shop.isOpen) {
            vx = 0;
            vy = 0;
        }

        let direction = null;
        if (vx !== 0 || vy !== 0) {
            if (vx === 0 && vy < 0) direction = 'up';
            else if (vx === 0 && vy > 0) direction = 'down';
            else if (vy === 0 && vx < 0) direction = 'left';
            else if (vy === 0 && vx > 0) direction = 'right';
            else if (vx > 0 && vy < 0) direction = 'upright';
            else if (vx < 0 && vy < 0) direction = 'upleft';
            else if (vx > 0 && vy > 0) direction = 'downright';
            else if (vx < 0 && vy > 0) direction = 'downleft';
        }

        if ((this.sprintKey.isDown || this.mobileControls.sprint) && this.playerStamina > 5 && (vx !== 0 || vy !== 0) && !this.bow.drawing) {
            sprinting = true;
            speed = 150;
            this.playerStamina -= 20 * (delta / 1000);
            this.lastStaminaUseTime = time;
            if (this.playerStamina < 0) this.playerStamina = 0;
        } else {
            //regen stamina when not sprinting
            if (time - this.lastStaminaUseTime > this.staminaRegenDelay) {
                this.playerStamina += (this.staminaRegenRate * delta) / 1000;
                this.playerStamina = Math.min(this.playerStamina, this.playerMaxStamina);
            }
        }
        this.updateStaminaBar();
        this.bars.update(delta);

        const running = sprinting && !this.combat.attacking && !this.player.dead;
        if (this.combat.attacking || this.player.dead) {
            // the swing controls the player's pose and facing
        } else if (!direction) {
            this.player.anims.play('idle-' + this.lastDirection, true);
        } else {
            this.player.anims.play((running ? 'run-' : 'walk-') + direction, true);
            this.lastDirection = direction;
        }
        this.sprintEffects.update(running, direction, delta);

        if(vx != 0){this.vxp = vx;}
        if(vy != 0){this.vyp = vy;}
        
        if(vx != 0 && vy != 0)
        {
            vx = vx * 0.72;
            vy = vy * 0.72;
        }
        this.player.setFixedRotation();

        speed *= this.bow.moveScale;
        const velX = vx * speed * (delta / 1000);
        const velY = vy * speed * (delta / 1000);
        const velocity = this.combat.adjustVelocity(velX, velY, delta);
        this.player.setVelocity(velocity.x, velocity.y);

        if (Phaser.Input.Keyboard.JustDown(this.attackKey)) {
            this.attackMelee();
        }

        const insideCastle = Phaser.Geom.Rectangle.Contains(this.castle, this.player.x, this.player.y);
        const insideTavern = Phaser.Geom.Rectangle.Contains(this.tavern, this.player.x, this.player.y);
        const insideTownhall = Phaser.Geom.Rectangle.Contains(this.townhall, this.player.x, this.player.y);
        const insideWeaponsmith = Phaser.Geom.Rectangle.Contains(this.weaponsmith, this.player.x, this.player.y);

        if(insideCastle || insideTavern || insideTownhall || insideWeaponsmith)
        {
            this.buildLayer2.setVisible(false);
            this.topsLayer.setVisible(false);
            this.shopkeeper.setVisible(true);
        }
        else{
            this.buildLayer2.setVisible(true);
            this.topsLayer.setVisible(true);
            this.shopkeeper.setVisible(false);
        }

        const atCounter = area => Phaser.Geom.Rectangle.Contains(area, this.player.x, this.player.y);
        this.nearShop = atCounter(this.tavernshop) ? 'potions' : atCounter(this.smithshop) ? 'smith' : null;
        if(this.nearShop)
        {
            this.shopText.setText(this.isMobile ? "Tap 💬 to talk" : "Press E to talk");
        }
        this.shopText.setVisible(!!this.nearShop && !this.shop.isOpen);

        if(this.btnTalk)
        {
            const visible =
                this.isMobile && !!this.nearShop && !this.shop.isOpen;

            this.btnTalk.setVisible(visible);
            this.btnTalk.label.setVisible(visible);
        }


        this.combat.update(delta);
        this.bow.update(delta);
        this.updateEnemies(delta);

        if (Phaser.Input.Keyboard.JustDown(this.potionKey)) {
            this.usePotion();
        }

    }

    attackMelee() {
        if (this.shop.isOpen) return;
        this.combat.attack();
    }

    enemyAttack(enemy) {
        if (enemy.attacking) return;
        
        enemy.attacking = true;

        let animKey = 'enemy1-attack-down';
        if (Math.abs(this.player.x - enemy.x) > Math.abs(this.player.y - enemy.y)) {
            animKey = (this.player.x < enemy.x) ? 'enemy1-attack-left' : 'enemy1-attack-right';
        } else {
            animKey = (this.player.y < enemy.y) ? 'enemy1-attack-up' : 'enemy1-attack-down';
        }

        enemy.anims.play(animKey, true);

        //attack hitbox
        const hitbox = this.matter.add.rectangle(
            enemy.x, enemy.y + 10, 24, 24, { isSensor: true, label: 'enemyAttackHitbox' }
        );

        this.time.delayedCall(300, () => {
            if (hitbox) {
                this.matter.world.remove(hitbox);
            }
        });

        enemy.once('animationcomplete', () => {
            enemy.attacking = false;
        });

        this.time.delayedCall(800, () => {
            enemy.attacking = false;
        });
    }

    damageEnemy(enemy, damage, heavy = false) {
        if (enemy.isDead) return;

        enemy.health -= damage;
        this.showDamageText(enemy.x, enemy.y, `-${damage}`, heavy ? '#ffd23c' : '#ff3c00', heavy ? 22 : 15);

        if (enemy.health <= 0) {
            enemy.attacking = false;
            enemy.setStatic(false);
            enemy.setVelocity(0, 0);

            enemy.setVisible(false);
            enemy.shadow.setVisible(false);
            const coinReward = 5;
            this.money += coinReward;
            this.updateMoneyText();
            this.score += 100;
            this.updateScoreText();
            this.createScorePopup(enemy.x, enemy.y, 100);

            enemy.isDead = true;
            enemy.clearTint();

            this.time.delayedCall(20000, () => { // 20 seconds
                enemy.health = 100;
                enemy.setPosition(enemy.spawnX, enemy.spawnY);
                enemy.setStatic(true);
                enemy.attacking = false;
                enemy.isDead = false;

                enemy.setVisible(true);
                enemy.shadow.setVisible(true);
                enemy.anims.play('enemy1-idle', true);
            });

        } else {
            // white flash, then red
            enemy.setTintFill(0xffffff);
            this.time.delayedCall(70, () => { if (!enemy.isDead) enemy.setTint(0xff6060); });
            this.time.delayedCall(180, () => enemy.clearTint());
        }
    }

    damagePlayer(amount) {
        if (this.player.dead) return;
        this.shop.close();

        this.playerhealth -= amount;
        this.playerhealth = Phaser.Math.Clamp(this.playerhealth, 0, this.playermaxHealth);
        this.updateHealthBar();
        // this.showDamageText(this.player.x, this.player.y, `-${amount}`, '#ff0000');
        

        if (this.playerhealth <= 0) {
            this.playerhealth = 0;
            this.updateHealthBar();
            this.player.dead = true;

            // Freeze player
            this.player.setTint(0x000000);
            this.player.anims.stop();
            this.player.setStatic(true);

            // Dark overlay
            const overlay = this.add.rectangle(
                this.cameras.main.width / 2,
                this.cameras.main.height / 2,
                this.cameras.main.width,
                this.cameras.main.height,
                0x000000,
                0.75
            )
            .setScrollFactor(0)
            .setDepth(9999999);

            // YOU DIED text
            const deathText = this.add.text(
                this.cameras.main.width / 2,
                this.cameras.main.height / 2 - 50,
                "YOU DIED",
                {
                    fontSize: "48px",
                    color: "#ff0000",
                    fontStyle: "bold"
                }
            )
            .setOrigin(0.5)
            .setScrollFactor(0)
            .setDepth(10000000);

            // Main Menu button
            const menuButton = this.add.text(
                this.cameras.main.width / 2,
                this.cameras.main.height / 2 + 40,
                "Main Menu",
                {
                    fontSize: "28px",
                    backgroundColor: "#333333",
                    color: "#ffffff",
                    padding: { x: 20, y: 10 }
                }
            )
            .setOrigin(0.5)
            .setScrollFactor(0)
            .setDepth(10000000)
            .setInteractive({ useHandCursor: true });

            menuButton.on("pointerdown", () => {
                this.scene.start(SCENE_KEYS.MAINMENU_SCENE);
            });

            return;
        }
    }

    showDamageText(x, y, amount, color = '#ff3c00', size = 15) {
        const dmgText = this.add.text(x, y - 20, amount, {
            fontFamily: 'Arial',
            fontSize: `${size}px`,
            color: color,
            stroke: '#000000',
            strokeThickness: 3,
        }).setOrigin(0.5);
        dmgText.setDepth(100000002);

        this.tweens.add({
            targets: dmgText,
            y: y - 50,
            alpha: 0,
            duration: 800,
            ease: 'Cubic.easeOut',
            onComplete: () => dmgText.destroy()
        });
    }

    updateHealthBar() {
        this.bars.setHealth(this.playerhealth, this.playermaxHealth);
    }

    updateStaminaBar() {
        this.bars.setStamina(this.playerStamina, this.playerMaxStamina);
    }

    updateScoreText() {
        if (this.scoreText) {
            this.scoreText.setText('Score: ' + this.score);
        }
    }

    createScorePopup(x, y, amount) {
        const popup = this.add.text(x, y-20, `Score +${amount}`, {
            fontFamily: 'Arial',
            fontSize: '14px',
            color: '#0000ff',
            stroke: '#000000',
            strokeThickness: 2,
        });
        popup.setOrigin(0.5); 

        this.tweens.add({
            targets: popup,
            y: y - 80,    
            alpha: 0,     
            duration: 800,   
            ease: 'Cubic.easeOut',
            onComplete: () => popup.destroy()
        });
    }

    updateMoneyText() {
        if (this.moneyText) {
            this.moneyText.setText(this.money.toString());
        }
    }


    updatePotionUI() {
        this.potionCountText.setText("x" + this.potionCount);
    }

    updateArrowUI() {
        const { owned, arrows } = this.bow;
        this.arrowIcon.setVisible(owned);
        this.arrowCountText.setVisible(owned).setText("x" + arrows);
        if (this.btnBow) {
            this.btnBow.setVisible(owned);
            this.btnBow.label.setVisible(owned);
        }
    }

    usePotion() {
        if (this.shop.isOpen) return;
        if (this.potionCount <= 0) {
            return; 
        }

        if (this.playerhealth >= this.playermaxHealth) {
            return; 
        }

        // heal
        this.playerhealth += this.potionHealAmount;
        if (this.playerhealth > this.playermaxHealth) {
            this.playerhealth = this.playermaxHealth;
        }

        this.updateHealthBar();
        this.potionCountText.setText("x" + this.potionCount);
        this.cameras.main.flash(150, 0, 255, 0);

        // reduce potion count
        this.potionCount--;
        this.potionCountText.setText("x" + this.potionCount);
    }

    worldToGrid(x, y) {
        return {
            x: Math.floor(x / 32),
            y: Math.floor(y / 32)
        };
    }

    // Walls are thousands of single tiles. Joining neighbours into long
    // rectangles gives the physics engine far fewer bodies to check.
    createWallBodies(layer, waterLayer) {
        const rects = [];
        // which 16px squares stop arrows: every wall and fence, but not water
        this.arrowWalls = new Uint8Array((layer.width / 16) * (layer.height / 16));
        this.arrowWallCols = layer.width / 16;
        layer.forEachTile(tile => {
            if (!tile || !tile.collides) return;
            const group = tile.getCollisionGroup();
            if (!group || !group.objects) return;
            group.objects.forEach(o => {
                const rect = { x: tile.pixelX + o.x, y: tile.pixelY + o.y, w: o.width, h: o.height };
                rects.push(rect);
                if (waterLayer.hasTileAt(tile.x, tile.y)) return;
                for (let y = rect.y; y < rect.y + rect.h; y += 16) {
                    for (let x = rect.x; x < rect.x + rect.w; x += 16) {
                        this.arrowWalls[(y / 16) * this.arrowWallCols + x / 16] = 1;
                    }
                }
            });
        });

        // side by side, same height
        rects.sort((a, b) => a.y - b.y || a.h - b.h || a.x - b.x);
        const rows = [];
        rects.forEach(r => {
            const last = rows[rows.length - 1];
            if (last && last.y === r.y && last.h === r.h && last.x + last.w === r.x) last.w += r.w;
            else rows.push(r);
        });

        // stacked, same width
        rows.sort((a, b) => a.x - b.x || a.w - b.w || a.y - b.y);
        const walls = [];
        rows.forEach(r => {
            const last = walls[walls.length - 1];
            if (last && last.x === r.x && last.w === r.w && last.y + last.h === r.y) last.h += r.h;
            else walls.push(r);
        });

        walls.forEach(r => {
            this.matter.add.rectangle(r.x + r.w / 2, r.y + r.h / 2, r.w, r.h, { isStatic: true });
        });
    }

    isArrowWall(x, y) {
        const col = Math.floor(x / 16);
        const row = Math.floor(y / 16);
        if (col < 0 || row < 0 || col >= this.arrowWallCols) return true;
        return this.arrowWalls[row * this.arrowWallCols + col] !== 0;
    }

    stopEnemy(enemy) {
        if (enemy.isStatic()) return;
        enemy.setVelocity(0);
        enemy.setStatic(true);
    }

    updateEnemies(delta) {
        const px = this.player.x;
        const py = this.player.y;
        const now = this.time.now;

        this.flowField.setTarget(Math.floor(px / 32), Math.floor(py / 32));

        for (const enemy of this.enemies) {
            if (enemy.isDead) continue;

            const distance = Math.hypot(enemy.x - px, enemy.y - py);

            // far away: hide it, pause its animation and skip everything else
            const asleep = distance > AWAKE_RANGE;
            if (asleep !== enemy.asleep) {
                enemy.asleep = asleep;
                enemy.setActive(!asleep).setVisible(!asleep);
                enemy.shadow.setVisible(!asleep);
                if (asleep) {
                    enemy.nextPoint = null;
                    this.stopEnemy(enemy);
                }
            }
            if (asleep) continue;

            if (enemy.depth !== enemy.y) {
                enemy.setDepth(enemy.y);
                enemy.shadow.setDepth(enemy.y - 1);
            }
            enemy.shadow.setPosition(enemy.x, enemy.y + (enemy.height * (1 - enemy.originY)) - 1);

            if (this.combat.updateReeling(enemy, now, delta)) continue;

            if (distance < CHASE_RANGE || now < enemy.alertUntil) {
                this.chasePlayer(enemy, distance, now);
            } else {
                enemy.nextPoint = null;
                this.stopEnemy(enemy);
                enemy.anims.play('enemy1-idle', true);
            }
        }
    }

    chasePlayer(enemy, distance, now) {
        // Every so often an enemy re-centres on its own tile before moving on. This
        // frees it when something is in the way, and gives a moving player a chance to
        // escape. Raise REPLAN_DELAY to make enemies more aggressive.
        if (now > enemy.replanAt) {
            enemy.replanAt = now + REPLAN_DELAY;
            enemy.nextPoint = { x: Math.floor(enemy.x / 32), y: Math.floor(enemy.y / 32) };
        }

        if (!enemy.nextPoint) {
            if (distance < ATTACK_RANGE) {
                this.stopEnemy(enemy);
                if (!enemy.attacking) this.enemyAttack(enemy);
                return;
            }

            const tileX = Math.floor(enemy.x / 32);
            const tileY = Math.floor(enemy.y / 32);
            if (tileX === this.flowField.targetX && tileY === this.flowField.targetY) {
                // same tile as the player: walk straight at them
                this.moveEnemyTowards(enemy, this.player.x, this.player.y);
                return;
            }

            enemy.nextPoint = this.flowField.nextStep(tileX, tileY);
            if (!enemy.nextPoint) {
                // no way to the player
                this.stopEnemy(enemy);
                enemy.anims.play('enemy1-idle', true);
                return;
            }
        }

        const tx = enemy.nextPoint.x * 32 + 16;
        const ty = enemy.nextPoint.y * 32 + 16;
        if (Math.hypot(tx - enemy.x, ty - enemy.y) < 12) {
            enemy.nextPoint = null;
        } else {
            this.moveEnemyTowards(enemy, tx, ty);
        }
    }

    moveEnemyTowards(enemy, tx, ty) {
        const dx = tx - enemy.x;
        const dy = ty - enemy.y;
        const dist = Math.hypot(dx, dy) || 1;
        const vel = (enemy.speed * this.game.loop.delta) / 16;

        if (enemy.isStatic()) enemy.setStatic(false);
        enemy.setVelocity((dx / dist) * vel, (dy / dist) * vel);

        if (Math.abs(dx) > Math.abs(dy)) {
            enemy.anims.play(dx < 0 ? 'enemy1-walk-left' : 'enemy1-walk-right', true);
        } else {
            enemy.anims.play(dy < 0 ? 'enemy1-walk-up' : 'enemy1-walk-down', true);
        }
    }

    createMobileControls() {
        const alpha = 0.35;

        const makeButton = (x, y, label) => {
            const btn = this.add.circle(x, y, 35, 0xffffff, alpha);

            btn.setScrollFactor(0);
            btn.setDepth(999999999);
            btn.setInteractive();

            const txt = this.add.text(x, y, label, {
                fontSize: "24px",
                color: "#000000",
                fontStyle: "bold",
            });

            txt.setOrigin(0.5);
            txt.setScrollFactor(0);
            txt.setDepth(1000000000);

            btn.label = txt;
            return btn;
        };

        const makeButton2 = (x, y, label) => {
            const btn = this.add.circle(x, y, 40, 0xffffff, alpha);

            btn.setScrollFactor(0);
            btn.setDepth(999999999);
            btn.setInteractive();

            const txt = this.add.text(x, y, label, {
                fontSize: "24px",
                color: "#000000",
                fontStyle: "bold",
            });

            txt.setOrigin(0.5);
            txt.setScrollFactor(0);
            txt.setDepth(1000000000);

            btn.label = txt;
            return btn;
        };

        const h = this.cameras.main.height;
        const w = this.cameras.main.width;

        const joyHomeX = 260;
        const joyHomeY = h - 180;
        const radius = 70;

        this.mobileControls.moveX = 0;
        this.mobileControls.moveY = 0;

        this.joyBase = this.add
            .circle(joyHomeX, joyHomeY, radius, 0xffffff, 0.25)
            .setScrollFactor(0)
            .setDepth(100000000);

        this.joyThumb = this.add
            .circle(joyHomeX, joyHomeY, 30, 0xffffff, 0.6)
            .setScrollFactor(0)
            .setDepth(100000001);

        this.joystickActive = false;
        this.joyPointerId = null;
        this._joyOriginX = joyHomeX;
        this._joyOriginY = joyHomeY;

        // Floating joystick activation
        this.input.on("pointerdown", (pointer) => {
            if (this.joystickActive) return;

            // Only allow joystick on left half
            if (pointer.x > w * 0.5) return;

            this.joystickActive = true;
            this.joyPointerId = pointer.id;

            this._joyOriginX = joyHomeX;
            this._joyOriginY = joyHomeY;

            this.mobileControls.moveX = 0;
            this.mobileControls.moveY = 0;

            this.joyThumb.x = joyHomeX;
            this.joyThumb.y = joyHomeY;

            this.skipFirstJoyMove = true;

            this.touchStartX = pointer.x;
            this.touchStartY = pointer.y;
        });

        this.input.on("pointermove", (pointer) => {
            // console.log(
            //     "move",
            //     pointer.id,
            //     pointer.x,
            //     pointer.y,
            //     "origin",
            //     this._joyOriginX,
            //     this._joyOriginY
            // );
            
            if (!this.joystickActive) return;
            if (pointer.id !== this.joyPointerId) return;

            if (this.skipFirstJoyMove) {
                this.skipFirstJoyMove = false;
                return;
            }

            let dx = pointer.x - this.touchStartX;
            let dy = pointer.y - this.touchStartY;

            const dist = Math.hypot(dx, dy);

            if (dist > radius) {
                dx = (dx / dist) * radius;
                dy = (dy / dist) * radius;
            }

            this.joyThumb.setPosition(
                this._joyOriginX + dx,
                this._joyOriginY + dy
            );

            this.mobileControls.moveX = dx / radius;
            this.mobileControls.moveY = dy / radius;
        });

        const stopJoystick = (pointer) => {
            if (pointer.id !== this.joyPointerId) return;
            this.releaseJoystick();
        };

        this.releaseJoystick = () => {
            this.joystickActive = false;
            this.joyPointerId = null;

            this.mobileControls.moveX = 0;
            this.mobileControls.moveY = 0;

            this.joyBase.setPosition(joyHomeX, joyHomeY);
            this.joyThumb.setPosition(joyHomeX, joyHomeY);
        };

        this.input.on("pointerup", stopJoystick);
        this.input.on("pointerupoutside", stopJoystick);

        // Action buttons
        this.btnAttack = makeButton2(w - 230, h - 150, "⚔");
        this.btnSprint = makeButton2(w - 320, h - 150, "⚡");
        this.btnPotion = makeButton(w - 220, h - 400, "🧪");

        this.btnTalk = makeButton(w - 220, h - 300, "💬");
        this.btnTalk.setVisible(false);
        this.btnTalk.label.setVisible(false);

        // hold to draw, let go to shoot (hidden until the player owns a bow)
        this.btnBow = makeButton(w - 230, h - 230, "🏹");
        this.btnBow.setVisible(false);
        this.btnBow.label.setVisible(false);

        const bindHold = (button, key) => {
            button.on("pointerdown", () => {
                this.mobileControls[key] = true;
            });

            button.on("pointerup", () => {
                this.mobileControls[key] = false;
            });

            button.on("pointerout", () => {
                this.mobileControls[key] = false;
            });

            button.on("pointerupoutside", () => {
                this.mobileControls[key] = false;
            });
        };

        bindHold(this.btnSprint, "sprint");
        bindHold(this.btnBow, "bow");

        this.btnAttack.on("pointerdown", () => {
            this.attackMelee();
        });

        this.btnPotion.on("pointerdown", () => {
            this.usePotion();
        });

        this.btnTalk.on("pointerdown", () => {
            if (this.nearShop) {
                this.shop.open(this.nearShop);
            }
        });
    }


}